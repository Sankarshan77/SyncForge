package com.syncforge.workspace;

import com.syncforge.auth.AuthUserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/workspaces")
@Tag(name = "Workspaces", description = "Collaborative workspace management and membership")
public class WorkspaceController {

    private final WorkspaceService workspaceService;

    public WorkspaceController(WorkspaceService workspaceService) {
        this.workspaceService = workspaceService;
    }

    @GetMapping
    @Operation(summary = "List workspaces accessible to the authenticated user")
    public ResponseEntity<List<WorkspaceDtos.WorkspaceResponse>> list(@AuthenticationPrincipal AuthUserPrincipal principal) {
        return ResponseEntity.ok(workspaceService.listUserWorkspaces(principal.userId()));
    }

    @PostMapping
    @Operation(summary = "Create a new workspace")
    public ResponseEntity<WorkspaceDtos.WorkspaceResponse> create(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @Valid @RequestBody WorkspaceDtos.CreateWorkspaceRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(workspaceService.createWorkspace(principal.userId(), request));
    }

    @GetMapping("/{workspaceId}")
    @Operation(summary = "Get workspace details and members")
    public ResponseEntity<WorkspaceDtos.WorkspaceDetailResponse> get(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @PathVariable UUID workspaceId
    ) {
        return ResponseEntity.ok(workspaceService.getWorkspaceDetail(workspaceId, principal.userId()));
    }

    @PostMapping("/{workspaceId}/members")
    @Operation(summary = "Add a member to a workspace")
    public ResponseEntity<WorkspaceDtos.MemberResponse> addMember(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @PathVariable UUID workspaceId,
            @Valid @RequestBody WorkspaceDtos.AddMemberRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(workspaceService.addMember(workspaceId, principal.userId(), request));
    }
}
