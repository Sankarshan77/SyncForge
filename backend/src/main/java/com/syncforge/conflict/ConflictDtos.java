package com.syncforge.conflict;

import jakarta.validation.constraints.NotNull;

import java.time.Instant;
import java.util.UUID;

public final class ConflictDtos {
    private ConflictDtos() {}

    public record ConflictResponse(
            UUID id,
            UUID documentId,
            String documentTitle,
            UUID workspaceId,
            String fieldName,
            String localValue,
            String serverValue,
            UUID localOperationId,
            UUID serverOperationId,
            long baseRevision,
            long serverRevision,
            ConflictStatus status,
            ConflictResolution resolution,
            String resolvedValue,
            UUID resolvedBy,
            Instant createdAt,
            Instant resolvedAt
    ) {}

    public record ResolveConflictRequest(
            @NotNull ConflictResolution resolution,
            String resolvedValue
    ) {}
}
