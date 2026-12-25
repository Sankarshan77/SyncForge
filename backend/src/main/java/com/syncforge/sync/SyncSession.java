package com.syncforge.sync;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "sync_sessions")
public class SyncSession {

    @Id
    private UUID id;

    @Column(name = "client_id", nullable = false)
    private UUID clientId;

    @Column(name = "workspace_id", nullable = false)
    private UUID workspaceId;

    @Column(name = "last_server_sequence", nullable = false)
    private long lastServerSequence;

    @Column(name = "last_sync_at", nullable = false)
    private Instant lastSyncAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private SyncSessionStatus status;

    protected SyncSession() {}

    public SyncSession(UUID id, UUID clientId, UUID workspaceId, long lastServerSequence, SyncSessionStatus status) {
        this.id = id;
        this.clientId = clientId;
        this.workspaceId = workspaceId;
        this.lastServerSequence = lastServerSequence;
        this.lastSyncAt = Instant.now();
        this.status = status;
    }

    public UUID getId() { return id; }
    public UUID getClientId() { return clientId; }
    public UUID getWorkspaceId() { return workspaceId; }
    public long getLastServerSequence() { return lastServerSequence; }
    public void setLastServerSequence(long lastServerSequence) {
        this.lastServerSequence = lastServerSequence;
        this.lastSyncAt = Instant.now();
    }
    public Instant getLastSyncAt() { return lastSyncAt; }
    public void setLastSyncAt(Instant lastSyncAt) { this.lastSyncAt = lastSyncAt; }
    public SyncSessionStatus getStatus() { return status; }
    public void setStatus(SyncSessionStatus status) { this.status = status; }
}
