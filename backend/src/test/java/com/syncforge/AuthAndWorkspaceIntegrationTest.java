package com.syncforge;

import com.syncforge.auth.AuthDtos;
import com.syncforge.document.DocumentDtos;
import com.syncforge.workspace.WorkspaceDtos;
import com.syncforge.workspace.WorkspaceRole;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.*;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class AuthAndWorkspaceIntegrationTest extends AbstractIntegrationTest {

    @Autowired
    private TestRestTemplate rest;

    @Test
    void fullAuthWorkspaceAndDocumentFlow() {
        String emailA = "alice-" + UUID.randomUUID() + "@syncforge.dev";
        String emailB = "bob-" + UUID.randomUUID() + "@syncforge.dev";

        // Register Alice
        ResponseEntity<AuthDtos.AuthResponse> regA = rest.postForEntity(
                "/api/v1/auth/register",
                new AuthDtos.RegisterRequest("Alice", emailA, "StrongPass123!"),
                AuthDtos.AuthResponse.class
        );
        assertThat(regA.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(regA.getBody()).isNotNull();
        String tokenA = regA.getBody().accessToken();
        String refreshA = regA.getBody().refreshToken();

        // Refresh token rotation
        ResponseEntity<AuthDtos.AuthResponse> refreshed = rest.postForEntity(
                "/api/v1/auth/refresh",
                new AuthDtos.RefreshRequest(refreshA),
                AuthDtos.AuthResponse.class
        );
        assertThat(refreshed.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(refreshed.getBody()).isNotNull();
        tokenA = refreshed.getBody().accessToken();

        // Register Bob
        ResponseEntity<AuthDtos.AuthResponse> regB = rest.postForEntity(
                "/api/v1/auth/register",
                new AuthDtos.RegisterRequest("Bob", emailB, "StrongPass123!"),
                AuthDtos.AuthResponse.class
        );
        assertThat(regB.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        String tokenB = regB.getBody().accessToken();

        // Alice creates workspace
        HttpHeaders headersA = bearer(tokenA);
        ResponseEntity<WorkspaceDtos.WorkspaceResponse> wsRes = rest.exchange(
                "/api/v1/workspaces",
                HttpMethod.POST,
                new HttpEntity<>(new WorkspaceDtos.CreateWorkspaceRequest("Core Platform"), headersA),
                WorkspaceDtos.WorkspaceResponse.class
        );
        assertThat(wsRes.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        UUID wsId = wsRes.getBody().id();

        // Bob cannot access Alice's workspace
        HttpHeaders headersB = bearer(tokenB);
        ResponseEntity<String> forbidden = rest.exchange(
                "/api/v1/workspaces/" + wsId + "/documents",
                HttpMethod.GET,
                new HttpEntity<>(headersB),
                String.class
        );
        assertThat(forbidden.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // Alice creates a document
        ResponseEntity<DocumentDtos.DocumentResponse> docRes = rest.exchange(
                "/api/v1/workspaces/" + wsId + "/documents",
                HttpMethod.POST,
                new HttpEntity<>(new DocumentDtos.CreateDocumentRequest(null, "Design Spec", "Initial", "Body"), headersA),
                DocumentDtos.DocumentResponse.class
        );
        assertThat(docRes.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(docRes.getBody().currentRevision()).isEqualTo(1L);

        // Alice adds Bob as EDITOR
        ResponseEntity<WorkspaceDtos.MemberResponse> addMember = rest.exchange(
                "/api/v1/workspaces/" + wsId + "/members",
                HttpMethod.POST,
                new HttpEntity<>(new WorkspaceDtos.AddMemberRequest(emailB, WorkspaceRole.EDITOR), headersA),
                WorkspaceDtos.MemberResponse.class
        );
        assertThat(addMember.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        // Now Bob can read the document
        ResponseEntity<DocumentDtos.DocumentResponse> bobGet = rest.exchange(
                "/api/v1/documents/" + docRes.getBody().id(),
                HttpMethod.GET,
                new HttpEntity<>(headersB),
                DocumentDtos.DocumentResponse.class
        );
        assertThat(bobGet.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(bobGet.getBody().title()).isEqualTo("Design Spec");
    }

    private HttpHeaders bearer(String token) {
        HttpHeaders h = new HttpHeaders();
        h.setBearerAuth(token);
        return h;
    }
}
