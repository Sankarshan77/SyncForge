package com.syncforge.device;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "devices")
public class Device {

    @Id
    private UUID id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "client_id", nullable = false, unique = true)
    private UUID clientId;

    @Column(name = "device_name", nullable = false, length = 150)
    private String deviceName;

    @Column(name = "last_seen_at", nullable = false)
    private Instant lastSeenAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected Device() {}

    public Device(UUID id, UUID userId, UUID clientId, String deviceName) {
        this.id = id;
        this.userId = userId;
        this.clientId = clientId;
        this.deviceName = deviceName;
        this.lastSeenAt = Instant.now();
        this.createdAt = this.lastSeenAt;
    }

    public UUID getId() { return id; }
    public UUID getUserId() { return userId; }
    public UUID getClientId() { return clientId; }
    public String getDeviceName() { return deviceName; }
    public void setDeviceName(String deviceName) { this.deviceName = deviceName; }
    public Instant getLastSeenAt() { return lastSeenAt; }
    public void touch() { this.lastSeenAt = Instant.now(); }
    public Instant getCreatedAt() { return createdAt; }
}
