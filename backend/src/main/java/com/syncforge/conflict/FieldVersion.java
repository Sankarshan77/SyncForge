package com.syncforge.conflict;

import jakarta.persistence.*;
import java.util.UUID;

@Entity
@Table(name = "field_versions")
public class FieldVersion {

    @Id
    private UUID id;

    @Column(name = "document_id", nullable = false)
    private UUID documentId;

    @Column(name = "field_name", nullable = false, length = 64)
    private String fieldName;

    @Column(nullable = false)
    private long revision;

    @Column(name = "last_operation_id", nullable = false)
    private UUID lastOperationId;

    protected FieldVersion() {}

    public FieldVersion(UUID id, UUID documentId, String fieldName, long revision, UUID lastOperationId) {
        this.id = id;
        this.documentId = documentId;
        this.fieldName = fieldName;
        this.revision = revision;
        this.lastOperationId = lastOperationId;
    }

    public UUID getId() { return id; }
    public UUID getDocumentId() { return documentId; }
    public String getFieldName() { return fieldName; }
    public long getRevision() { return revision; }
    public void setRevision(long revision) { this.revision = revision; }
    public UUID getLastOperationId() { return lastOperationId; }
    public void setLastOperationId(UUID lastOperationId) { this.lastOperationId = lastOperationId; }
}
