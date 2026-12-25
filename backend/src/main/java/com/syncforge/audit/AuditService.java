package com.syncforge.audit;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
public class AuditService {

    private final AuditLogRepository auditLogRepository;

    public AuditService(AuditLogRepository auditLogRepository) {
        this.auditLogRepository = auditLogRepository;
    }

    @Transactional
    public void record(UUID userId, UUID workspaceId, String action, UUID entityId, String metadata) {
        auditLogRepository.save(new AuditLog(
                UUID.randomUUID(),
                userId,
                workspaceId,
                action,
                entityId,
                metadata
        ));
    }
}
