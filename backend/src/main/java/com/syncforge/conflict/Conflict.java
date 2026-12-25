package com.syncforge.conflict;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "conflicts")
public class Conflict {

    @Id
    private UUID id;

    @Column(name = "document_id", nullable = false)
    private UUID documentId;

    @Column(name = "workspace_id", nullable = false)
    private UUID workspaceId;

    @Column(name = "field_name", nullable = false, length = 64)
    private String fieldName;

    @Column(name = "local_value", columnDefinition = "TEXT")
    private String localValue;

    @Column(name = "server_value", columnDefinition = "TEXT")
    private String serverValue;

    @Column(name = "local_operation_id", nullable = false)
    private UUID localOperationId;

    @Column(name = "server_operation_id")
    private UUID serverOperationId;

    @Column(name = "base_revision", nullable = false)
    private long baseRevision;

    @Column(name = "server_revision", nullable = false)
    private long serverRevision;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private ConflictStatus status;

    @Enumerated(EnumType.STRING)
    @Column(length = 32)
    private ConflictResolution resolution;

    @Column(name = "resolved_value", columnDefinition = "TEXT")
    private String resolvedValue;

    @Column(name = "resolved_by")
    private UUID resolvedBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "resolved_at")
    private Instant resolvedAt;

    protected Conflict() {}

    public Conflict(
            UUID id,
            UUID documentId,
            UUID workspaceId,
            String fieldName,
            String localValue,
            String serverValue,
            UUID localOperationId,
            UUID serverOperationId,
            long baseRevision,
            long serverRevision
    ) {
        this.id = id;
        this.documentId = documentId;
        this.workspaceId = workspaceId;
        this.fieldName = fieldName;
        this.localValue = localValue;
        this.serverValue = serverValue;
        this.localOperationId = localOperationId;
        this.serverOperationId = serverOperationId;
        this.baseRevision = baseRevision;
        this.serverRevision = serverRevision;
        this.status = ConflictStatus.OPEN;
        this.createdAt = Instant.now();
    }

    public UUID getId() { return id; }
    public UUID getDocumentId() { return documentId; }
    public UUID getWorkspaceId() { return workspaceId; }
    public String getFieldName() { return fieldName; }
    public String getLocalValue() { return localValue; }
    public String getServerValue() { return serverValue; }
    public UUID getLocalOperationId() { return localOperationId; }
    public UUID getServerOperationId() { return serverOperationId; }
    public long getBaseRevision() { return baseRevision; }
    public long getServerRevision() { return serverRevision; }
    public ConflictStatus getStatus() { return status; }
    public ConflictResolution getResolution() { return resolution; }
    public String getResolvedValue() { return resolvedValue; }
    public UUID getResolvedBy() { return resolvedBy; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getResolvedAt() { return resolvedAt; }

    public void resolve(ConflictResolution resolution, String resolvedValue, UUID resolvedBy) {
        this.status = ConflictStatus.RESOLVED;
        this.resolution = resolution;
        this.resolvedValue = resolvedValue;
        this.resolvedBy = resolvedBy;
        this.resolvedAt = Instant.now();
    }
}
