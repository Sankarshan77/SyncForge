package com.syncforge.sync;

import com.syncforge.auth.AuthUserPrincipal;
import com.syncforge.common.PagedResponse;
import com.syncforge.conflict.ConflictDtos;
import com.syncforge.conflict.ConflictResolutionEngine;
import com.syncforge.conflict.ConflictStatus;
import com.syncforge.operation.OperationStatus;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/sync")
@Tag(name = "Synchronization", description = "Push/Pull synchronization protocol, history, and conflict resolution")
public class SyncController {

    private final SyncService syncService;
    private final ConflictResolutionEngine conflictEngine;

    public SyncController(SyncService syncService, ConflictResolutionEngine conflictEngine) {
        this.syncService = syncService;
        this.conflictEngine = conflictEngine;
    }

    @PostMapping("/push")
    @Operation(summary = "Push a batch of local operations idempotently")
    public ResponseEntity<SyncDtos.PushResponse> push(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @Valid @RequestBody SyncDtos.PushRequest request
    ) {
        return ResponseEntity.ok(syncService.push(principal.userId(), request));
    }

    @GetMapping("/pull")
    @Operation(summary = "Pull remote operations, updated documents, and open conflicts since a server sequence")
    public ResponseEntity<SyncDtos.PullResponse> pull(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @RequestParam UUID workspaceId,
            @RequestParam(required = false) UUID clientId,
            @RequestParam(defaultValue = "0") long sinceSequence
    ) {
        return ResponseEntity.ok(syncService.pull(principal.userId(), workspaceId, clientId, sinceSequence));
    }

    @GetMapping("/status")
    @Operation(summary = "Get aggregated synchronization status and metrics for a workspace")
    public ResponseEntity<SyncDtos.SyncStatusResponse> status(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @RequestParam UUID workspaceId
    ) {
        return ResponseEntity.ok(syncService.getStatus(principal.userId(), workspaceId));
    }

    @GetMapping("/history")
    @Operation(summary = "Get paginated operation history for a workspace")
    public ResponseEntity<PagedResponse<SyncDtos.OperationHistoryItem>> history(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @RequestParam UUID workspaceId,
            @RequestParam(required = false) OperationStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ResponseEntity.ok(PagedResponse.from(
                syncService.getHistory(principal.userId(), workspaceId, status, PageRequest.of(page, Math.min(size, 100)))
        ));
    }

    @GetMapping("/conflicts")
    @Operation(summary = "List conflicts for a workspace")
    public ResponseEntity<List<ConflictDtos.ConflictResponse>> conflicts(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @RequestParam UUID workspaceId,
            @RequestParam(required = false) ConflictStatus status
    ) {
        return ResponseEntity.ok(conflictEngine.listConflicts(workspaceId, principal.userId(), status));
    }

    @PostMapping("/conflicts/{conflictId}/resolve")
    @Operation(summary = "Resolve an open conflict with an explicit policy")
    public ResponseEntity<ConflictDtos.ConflictResponse> resolveConflict(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @PathVariable UUID conflictId,
            @Valid @RequestBody ConflictDtos.ResolveConflictRequest request
    ) {
        return ResponseEntity.ok(conflictEngine.resolveConflict(conflictId, principal.userId(), request));
    }
}
