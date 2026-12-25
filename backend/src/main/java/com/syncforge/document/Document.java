package com.syncforge.document;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "documents")
public class Document {

    @Id
    private UUID id;

    @Column(name = "workspace_id", nullable = false)
    private UUID workspaceId;

    @Column(nullable = false, length = 500)
    private String title;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String description;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String content;

    @Column(name = "current_revision", nullable = false)
    private long currentRevision;

    @Column(nullable = false)
    private boolean deleted;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Document() {}

    public Document(UUID id, UUID workspaceId, String title, String description, String content) {
        this.id = id;
        this.workspaceId = workspaceId;
        this.title = title != null ? title : "";
        this.description = description != null ? description : "";
        this.content = content != null ? content : "";
        this.currentRevision = 1L;
        this.deleted = false;
        this.createdAt = Instant.now();
        this.updatedAt = this.createdAt;
    }

    public UUID getId() { return id; }
    public UUID getWorkspaceId() { return workspaceId; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title != null ? title : ""; this.updatedAt = Instant.now(); }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description != null ? description : ""; this.updatedAt = Instant.now(); }
    public String getContent() { return content; }
    public void setContent(String content) { this.content = content != null ? content : ""; this.updatedAt = Instant.now(); }
    public long getCurrentRevision() { return currentRevision; }
    public void setCurrentRevision(long currentRevision) { this.currentRevision = currentRevision; this.updatedAt = Instant.now(); }
    public boolean isDeleted() { return deleted; }
    public void setDeleted(boolean deleted) { this.deleted = deleted; this.updatedAt = Instant.now(); }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
