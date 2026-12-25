package com.syncforge.operation;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "operations")
public class Operation {

    @Id
    private UUID id;

    @Column(name = "operation_id", nullable = false, unique = true)
    private UUID operationId;

    @Column(name = "client_id", nullable = false)
    private UUID clientId;

    @Column(name = "entity_id", nullable = false)
    private UUID entityId;

    @Column(name = "workspace_id", nullable = false)
    private UUID workspaceId;

    @Column(name = "base_revision", nullable = false)
    private long baseRevision;

    @Enumerated(EnumType.STRING)
    @Column(name = "operation_type", nullable = false, length = 32)
    private OperationType operationType;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String payload;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private OperationStatus status;

    @Column(name = "server_sequence", unique = true)
    private Long serverSequence;

    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "processed_at", nullable = false)
    private Instant processedAt;

    protected Operation() {}

    public Operation(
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
            Instant createdAt
    ) {
        this.id = id;
        this.operationId = operationId;
        this.clientId = clientId;
        this.entityId = entityId;
        this.workspaceId = workspaceId;
        this.baseRevision = baseRevision;
        this.operationType = operationType;
        this.payload = payload;
        this.status = status;
        this.serverSequence = serverSequence;
        this.errorMessage = errorMessage;
        this.createdAt = createdAt != null ? createdAt : Instant.now();
        this.processedAt = Instant.now();
    }

    public UUID getId() { return id; }
    public UUID getOperationId() { return operationId; }
    public UUID getClientId() { return clientId; }
    public UUID getEntityId() { return entityId; }
    public UUID getWorkspaceId() { return workspaceId; }
    public long getBaseRevision() { return baseRevision; }
    public OperationType getOperationType() { return operationType; }
    public String getPayload() { return payload; }
    public OperationStatus getStatus() { return status; }
    public Long getServerSequence() { return serverSequence; }
    public String getErrorMessage() { return errorMessage; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getProcessedAt() { return processedAt; }
}
