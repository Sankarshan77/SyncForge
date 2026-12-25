package com.syncforge.device;

import com.syncforge.common.DomainExceptions.ForbiddenException;
import com.syncforge.common.DomainExceptions.ResourceNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

@Service
public class DeviceService {

    private final DeviceRepository deviceRepository;

    public DeviceService(DeviceRepository deviceRepository) {
        this.deviceRepository = deviceRepository;
    }

    @Transactional
    public DeviceDtos.DeviceResponse registerDevice(UUID userId, DeviceDtos.RegisterDeviceRequest request) {
        Device device = deviceRepository.findByClientId(request.clientId())
                .map(existing -> {
                    if (!existing.getUserId().equals(userId)) {
                        throw new ForbiddenException("Client ID is already registered to another user");
                    }
                    existing.setDeviceName(request.deviceName().trim());
                    existing.touch();
                    return existing;
                })
                .orElseGet(() -> new Device(
                        UUID.randomUUID(),
                        userId,
                        request.clientId(),
                        request.deviceName().trim()
                ));

        deviceRepository.save(device);
        return toDto(device);
    }

    @Transactional(readOnly = true)
    public List<DeviceDtos.DeviceResponse> listDevices(UUID userId) {
        return deviceRepository.findByUserIdOrderByLastSeenAtDesc(userId).stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public void deleteDevice(UUID userId, UUID deviceId) {
        Device device = deviceRepository.findById(deviceId)
                .orElseThrow(() -> new ResourceNotFoundException("Device not found"));
        if (!device.getUserId().equals(userId)) {
            throw new ForbiddenException("Cannot delete another user's device");
        }
        deviceRepository.delete(device);
    }

    @Transactional
    public void touchOrRegister(UUID userId, UUID clientId, String fallbackName) {
        deviceRepository.findByClientId(clientId).ifPresentOrElse(
                d -> {
                    d.touch();
                    deviceRepository.save(d);
                },
                () -> deviceRepository.save(new Device(UUID.randomUUID(), userId, clientId, fallbackName))
        );
    }

    private DeviceDtos.DeviceResponse toDto(Device d) {
        return new DeviceDtos.DeviceResponse(
                d.getId(),
                d.getClientId(),
                d.getDeviceName(),
                d.getLastSeenAt(),
                d.getCreatedAt()
        );
    }
}
