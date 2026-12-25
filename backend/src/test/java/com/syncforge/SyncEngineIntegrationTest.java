package com.syncforge;

import com.syncforge.auth.AuthDtos;
import com.syncforge.conflict.ConflictDtos;
import com.syncforge.conflict.ConflictResolution;
import com.syncforge.conflict.ConflictStatus;
import com.syncforge.document.DocumentDtos;
import com.syncforge.operation.OperationStatus;
import com.syncforge.operation.OperationType;
import com.syncforge.sync.SyncDtos;
import com.syncforge.workspace.WorkspaceDtos;
import com.syncforge.workspace.WorkspaceRole;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class SyncEngineIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private TestRestTemplate rest;

    @Test
    void nonConflictingConcurrentEditsAutoMergeAndIdempotencyHolds() {
        String tokenA = registerUser("Alice");
        String tokenB = registerUser("Bob");
        String emailB = getEmail(tokenB);

        UUID wsId = createWorkspace(tokenA, "Sync Lab WS");
        addMember(tokenA, wsId, emailB, WorkspaceRole.EDITOR);

        UUID clientA = UUID.randomUUID();
        UUID clientB = UUID.randomUUID();
        UUID docId = UUID.randomUUID();

        // Client A creates document via sync push
        UUID createOpId = UUID.randomUUID();
        SyncDtos.PushRequest createPush = new SyncDtos.PushRequest(
                clientA,
                wsId,
                "Device A",
                List.of(new SyncDtos.PushOperationItem(
                        createOpId,
                        docId,
                        OperationType.CREATE,
                        0L,
                        Map.of("title", "Project Alpha", "description", "Initial desc", "content", "Hello"),
                        Instant.now()
                ))
        );
        ResponseEntity<SyncDtos.PushResponse> createRes = push(tokenA, createPush);
        assertThat(createRes.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(createRes.getBody().acks().get(0).status()).isEqualTo(OperationStatus.ACCEPTED);

        // Duplicate push of same operationId must be idempotent
        ResponseEntity<SyncDtos.PushResponse> dupRes = push(tokenA, createPush);
        assertThat(dupRes.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(dupRes.getBody().acks().get(0).duplicate()).isTrue();

        // Client B pulls initial state (rev = 1)
        SyncDtos.PullResponse pullB = pull(tokenB, wsId, clientB, 0L);
        assertThat(pullB.documents()).hasSize(1);
        assertThat(pullB.documents().get(0).currentRevision()).isEqualTo(1L);

        // Both go offline: Client A changes title (baseRev=1), Client B changes description (baseRev=1)
        ResponseEntity<SyncDtos.PushResponse> pushA = push(tokenA, new SyncDtos.PushRequest(
                clientA, wsId, "Device A",
                List.of(new SyncDtos.PushOperationItem(
                        UUID.randomUUID(), docId, OperationType.UPDATE, 1L,
                        Map.of("title", "Project Alpha v2"), Instant.now()
                ))
        ));
        assertThat(pushA.getBody().acks().get(0).status()).isEqualTo(OperationStatus.ACCEPTED);
        assertThat(pushA.getBody().acks().get(0).newRevision()).isEqualTo(2L);

        ResponseEntity<SyncDtos.PushResponse> pushB = push(tokenB, new SyncDtos.PushRequest(
                clientB, wsId, "Device B",
                List.of(new SyncDtos.PushOperationItem(
                        UUID.randomUUID(), docId, OperationType.UPDATE, 1L,
                        Map.of("description", "Updated by B offline"), Instant.now()
                ))
        ));
        assertThat(pushB.getBody().acks().get(0).status()).isEqualTo(OperationStatus.MERGED);
        assertThat(pushB.getBody().acks().get(0).newRevision()).isEqualTo(3L);

        // Both pull and converge to identical merged document
        SyncDtos.PullResponse finalPull = pull(tokenA, wsId, clientA, 0L);
        DocumentDtos.DocumentResponse doc = finalPull.documents().get(0);
        assertThat(doc.title()).isEqualTo("Project Alpha v2");
        assertThat(doc.description()).isEqualTo("Updated by B offline");
        assertThat(doc.currentRevision()).isEqualTo(3L);
        assertThat(finalPull.openConflicts()).isEmpty();
    }

    @Test
    void sameFieldConcurrentEditsDetectConflictAndConvergeAfterResolution() {
        String tokenA = registerUser("Carol");
        String tokenB = registerUser("Dave");
        String emailB = getEmail(tokenB);

        UUID wsId = createWorkspace(tokenA, "Conflict WS");
        addMember(tokenA, wsId, emailB, WorkspaceRole.EDITOR);

        UUID clientA = UUID.randomUUID();
        UUID clientB = UUID.randomUUID();
        UUID docId = UUID.randomUUID();

        push(tokenA, new SyncDtos.PushRequest(
                clientA, wsId, "Device A",
                List.of(new SyncDtos.PushOperationItem(
                        UUID.randomUUID(), docId, OperationType.CREATE, 0L,
                        Map.of("title", "Original Title", "description", "Desc", "content", "Body"),
                        Instant.now()
                ))
        ));

        // Both edit 'title' from baseRevision = 1
        push(tokenA, new SyncDtos.PushRequest(
                clientA, wsId, "Device A",
                List.of(new SyncDtos.PushOperationItem(
                        UUID.randomUUID(), docId, OperationType.UPDATE, 1L,
                        Map.of("title", "Title from A"), Instant.now()
                ))
        ));

        ResponseEntity<SyncDtos.PushResponse> pushB = push(tokenB, new SyncDtos.PushRequest(
                clientB, wsId, "Device B",
                List.of(new SyncDtos.PushOperationItem(
                        UUID.randomUUID(), docId, OperationType.UPDATE, 1L,
                        Map.of("title", "Title from B"), Instant.now()
                ))
        ));

        assertThat(pushB.getBody().conflictCount()).isEqualTo(1);
        SyncDtos.OperationAck ackB = pushB.getBody().acks().get(0);
        assertThat(ackB.status()).isEqualTo(OperationStatus.CONFLICT);
        assertThat(ackB.conflictIds()).hasSize(1);
        UUID conflictId = ackB.conflictIds().get(0);

        // Server must still hold Title from A (never silently overwritten)
        SyncDtos.PullResponse pullBeforeResolve = pull(tokenB, wsId, clientB, 0L);
        assertThat(pullBeforeResolve.documents().get(0).title()).isEqualTo("Title from A");
        assertThat(pullBeforeResolve.openConflicts()).hasSize(1);

        // Resolve manually
        ResponseEntity<ConflictDtos.ConflictResponse> resolved = rest.exchange(
                "/api/v1/sync/conflicts/" + conflictId + "/resolve",
                HttpMethod.POST,
                new HttpEntity<>(
                        new ConflictDtos.ResolveConflictRequest(ConflictResolution.MANUAL_MERGE, "Title A + B Merged"),
                        bearer(tokenA)
                ),
                ConflictDtos.ConflictResponse.class
        );
        assertThat(resolved.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(resolved.getBody().status()).isEqualTo(ConflictStatus.RESOLVED);

        // Pull again: both clients see converged title and 0 open conflicts
        SyncDtos.PullResponse pullAfter = pull(tokenB, wsId, clientB, 0L);
        assertThat(pullAfter.documents().get(0).title()).isEqualTo("Title A + B Merged");
        assertThat(pullAfter.openConflicts()).isEmpty();
    }

    @Test
    void unauthorizedUserCannotPushToWorkspace() {
        String tokenA = registerUser("Eve");
        String tokenOutsider = registerUser("Mallory");
        UUID wsId = createWorkspace(tokenA, "Private WS");

        ResponseEntity<String> res = rest.exchange(
                "/api/v1/sync/push",
                HttpMethod.POST,
                new HttpEntity<>(new SyncDtos.PushRequest(
                        UUID.randomUUID(), wsId, "Evil",
                        List.of(new SyncDtos.PushOperationItem(
                                UUID.randomUUID(), UUID.randomUUID(), OperationType.CREATE, 0L,
                                Map.of("title", "Hack"), Instant.now()
                        ))
                ), bearer(tokenOutsider)),
                String.class
        );
        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    private String registerUser(String name) {
        String email = name.toLowerCase() + "-" + UUID.randomUUID() + "@syncforge.dev";
        ResponseEntity<AuthDtos.AuthResponse> res = rest.postForEntity(
                "/api/v1/auth/register",
                new AuthDtos.RegisterRequest(name, email, "StrongPass123!"),
                AuthDtos.AuthResponse.class
        );
        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return res.getBody().accessToken();
    }

    private String getEmail(String token) {
        return rest.exchange("/api/v1/auth/me", HttpMethod.GET, new HttpEntity<>(bearer(token)), AuthDtos.UserProfile.class)
                .getBody().email();
    }

    private UUID createWorkspace(String token, String name) {
        return rest.exchange(
                "/api/v1/workspaces", HttpMethod.POST,
                new HttpEntity<>(new WorkspaceDtos.CreateWorkspaceRequest(name), bearer(token)),
                WorkspaceDtos.WorkspaceResponse.class
        ).getBody().id();
    }

    private void addMember(String ownerToken, UUID wsId, String email, WorkspaceRole role) {
        rest.exchange(
                "/api/v1/workspaces/" + wsId + "/members", HttpMethod.POST,
                new HttpEntity<>(new WorkspaceDtos.AddMemberRequest(email, role), bearer(ownerToken)),
                WorkspaceDtos.MemberResponse.class
        );
    }

    private ResponseEntity<SyncDtos.PushResponse> push(String token, SyncDtos.PushRequest req) {
        return rest.exchange(
                "/api/v1/sync/push", HttpMethod.POST,
                new HttpEntity<>(req, bearer(token)),
                SyncDtos.PushResponse.class
        );
    }

    private SyncDtos.PullResponse pull(String token, UUID wsId, UUID clientId, long since) {
        return rest.exchange(
                "/api/v1/sync/pull?workspaceId=" + wsId + "&clientId=" + clientId + "&sinceSequence=" + since,
                HttpMethod.GET,
                new HttpEntity<>(bearer(token)),
                SyncDtos.PullResponse.class
        ).getBody();
    }

    private HttpHeaders bearer(String token) {
        HttpHeaders h = new HttpHeaders();
        h.setBearerAuth(token);
        return h;
    }
}
