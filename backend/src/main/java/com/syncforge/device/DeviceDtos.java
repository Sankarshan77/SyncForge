package com.syncforge.device;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

public final class DeviceDtos {
    private DeviceDtos() {}

    public record RegisterDeviceRequest(
            @NotNull UUID clientId,
            @NotBlank @Size(min = 1, max = 150) String deviceName
    ) {}

    public record DeviceResponse(
            UUID id,
            UUID clientId,
            String deviceName,
            Instant lastSeenAt,
            Instant createdAt
    ) {}
}
