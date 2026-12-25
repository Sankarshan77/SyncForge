package com.syncforge.device;

import com.syncforge.auth.AuthUserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/devices")
@Tag(name = "Devices", description = "Client device registration and tracking")
public class DeviceController {

    private final DeviceService deviceService;

    public DeviceController(DeviceService deviceService) {
        this.deviceService = deviceService;
    }

    @GetMapping
    @Operation(summary = "List registered devices for the authenticated user")
    public ResponseEntity<List<DeviceDtos.DeviceResponse>> list(@AuthenticationPrincipal AuthUserPrincipal principal) {
        return ResponseEntity.ok(deviceService.listDevices(principal.userId()));
    }

    @PostMapping("/register")
    @Operation(summary = "Register or heartbeat a client device")
    public ResponseEntity<DeviceDtos.DeviceResponse> register(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @Valid @RequestBody DeviceDtos.RegisterDeviceRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(deviceService.registerDevice(principal.userId(), request));
    }

    @DeleteMapping("/{deviceId}")
    @Operation(summary = "Remove a registered device")
    public ResponseEntity<Void> delete(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @PathVariable UUID deviceId
    ) {
        deviceService.deleteDevice(principal.userId(), deviceId);
        return ResponseEntity.noContent().build();
    }
}
