package com.syncforge.sync;

import com.syncforge.conflict.ConflictDtos;
import com.syncforge.document.DocumentDtos;
import com.syncforge.operation.OperationStatus;
import com.syncforge.operation.OperationType;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class SyncDtos {
    private SyncDtos() {}

    public record PushOperationItem(
            @NotNull UUID operationId,
            @NotNull UUID entityId,
            @NotNull OperationType operationType,
            long baseRevision,
            Map<String, String> modifiedFields,
            Instant createdAt
    ) {}

    public record PushRequest(
            @NotNull UUID clientId,
            @NotNull UUID workspaceId,
            String deviceName,
            @NotEmpty @Valid List<PushOperationItem> operations
    ) {}

    public record OperationAck(
            UUID operationId,
            UUID entityId,
            OperationStatus status,
            Long serverSequence,
            long newRevision,
            boolean duplicate,
            List<UUID> conflictIds,
            String errorMessage
    ) {}

    public record PushResponse(
            List<OperationAck> acks,
            long currentServerSequence,
            int processedCount,
            int conflictCount
    ) {}

    public record OperationHistoryItem(
            UUID id,
            UUID operationId,
            UUID clientId,
            UUID entityId,
            UUID workspaceId,
            long baseRevision,
            OperationType operationType,
            String payload,
            OperationStatus status,
            Long serverSequence,
            String errorMessage,
            Instant createdAt,
            Instant processedAt
    ) {}

    public record PullResponse(
            UUID workspaceId,
            long sinceSequence,
            long currentServerSequence,
            List<OperationHistoryItem> operations,
            List<DocumentDtos.DocumentResponse> documents,
            List<ConflictDtos.ConflictResponse> openConflicts,
            Instant syncedAt
    ) {}

    public record SyncStatusResponse(
            UUID workspaceId,
            long totalDocuments,
            long connectedDevices,
            long totalOperations,
            long acceptedOperations,
            long mergedOperations,
            long conflictOperations,
            long rejectedOperations,
            long openConflicts,
            long currentServerSequence,
            Instant lastSyncAt,
            List<OperationHistoryItem> recentActivity
    ) {}
}
