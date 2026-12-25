package com.syncforge.workspace;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class WorkspaceDtos {
    private WorkspaceDtos() {}

    public record CreateWorkspaceRequest(
            @NotBlank @Size(min = 2, max = 150) String name
    ) {}

    public record AddMemberRequest(
            @NotBlank @Email String email,
            @NotNull WorkspaceRole role
    ) {}

    public record MemberResponse(
            UUID userId,
            String name,
            String email,
            WorkspaceRole role
    ) {}

    public record WorkspaceResponse(
            UUID id,
            String name,
            UUID ownerId,
            WorkspaceRole currentUserRole,
            Instant createdAt
    ) {}

    public record WorkspaceDetailResponse(
            UUID id,
            String name,
            UUID ownerId,
            WorkspaceRole currentUserRole,
            Instant createdAt,
            List<MemberResponse> members
    ) {}
}
