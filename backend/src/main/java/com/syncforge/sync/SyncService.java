package com.syncforge.sync;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.syncforge.audit.AuditService;
import com.syncforge.conflict.*;
import com.syncforge.device.DeviceRepository;
import com.syncforge.device.DeviceService;
import com.syncforge.document.Document;
import com.syncforge.document.DocumentDtos;
import com.syncforge.document.DocumentRepository;
import com.syncforge.document.DocumentService;
import com.syncforge.operation.Operation;
import com.syncforge.operation.OperationRepository;
import com.syncforge.operation.OperationStatus;
import com.syncforge.operation.OperationType;
import com.syncforge.workspace.WorkspaceService;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

@Service
public class SyncService {

    private static final Logger log = LoggerFactory.getLogger(SyncService.class);
    private static final List<String> TRACKED_FIELDS = List.of("title", "description", "content");

    private final OperationRepository operationRepository;
    private final DocumentRepository documentRepository;
    private final DocumentService documentService;
    private final FieldVersionRepository fieldVersionRepository;
    private final ConflictResolutionEngine conflictEngine;
    private final SyncSessionRepository syncSessionRepository;
    private final WorkspaceService workspaceService;
    private final DeviceService deviceService;
    private final DeviceRepository deviceRepository;
    private final ConflictRepository conflictRepository;
    private final AuditService auditService;
    private final SyncEventPublisher eventPublisher;
    private final ObjectMapper objectMapper;
    private final Counter opsProcessedCounter;
    private final Counter opsConflictCounter;
    private final Timer pushTimer;

    public SyncService(
            OperationRepository operationRepository,
            DocumentRepository documentRepository,
            DocumentService documentService,
            FieldVersionRepository fieldVersionRepository,
            ConflictResolutionEngine conflictEngine,
            SyncSessionRepository syncSessionRepository,
            WorkspaceService workspaceService,
            DeviceService deviceService,
            DeviceRepository deviceRepository,
            ConflictRepository conflictRepository,
            AuditService auditService,
            SyncEventPublisher eventPublisher,
            ObjectMapper objectMapper,
            MeterRegistry meterRegistry
    ) {
        this.operationRepository = operationRepository;
        this.documentRepository = documentRepository;
        this.documentService = documentService;
        this.fieldVersionRepository = fieldVersionRepository;
        this.conflictEngine = conflictEngine;
        this.syncSessionRepository = syncSessionRepository;
        this.workspaceService = workspaceService;
        this.deviceService = deviceService;
        this.deviceRepository = deviceRepository;
        this.conflictRepository = conflictRepository;
        this.auditService = auditService;
        this.eventPublisher = eventPublisher;
        this.objectMapper = objectMapper;
        this.opsProcessedCounter = meterRegistry.counter("syncforge.operations.processed");
        this.opsConflictCounter = meterRegistry.counter("syncforge.operations.conflicts");
        this.pushTimer = meterRegistry.timer("syncforge.sync.push.duration");
    }

    @Transactional
    public SyncDtos.PushResponse push(UUID userId, SyncDtos.PushRequest request) {
        return pushTimer.record(() -> executePush(userId, request));
    }

    private SyncDtos.PushResponse executePush(UUID userId, SyncDtos.PushRequest request) {
        workspaceService.requireWriteAccess(request.workspaceId(), userId);
        String deviceName = request.deviceName() != null && !request.deviceName().isBlank()
                ? request.deviceName().trim()
                : "Client-" + request.clientId().toString().substring(0, 8);
        deviceService.touchOrRegister(userId, request.clientId(), deviceName);

        List<SyncDtos.OperationAck> acks = new ArrayList<>();
        int conflictCount = 0;
        long latestSeq = operationRepository.findMaxServerSequenceByWorkspaceId(request.workspaceId());

        for (SyncDtos.PushOperationItem item : request.operations()) {
            Optional<Operation> existing = operationRepository.findByOperationId(item.operationId());
            if (existing.isPresent()) {
                Operation prior = existing.get();
                long currentRev = documentRepository.findById(prior.getEntityId())
                        .map(Document::getCurrentRevision)
                        .orElse(0L);
                acks.add(new SyncDtos.OperationAck(
                        prior.getOperationId(),
                        prior.getEntityId(),
                        prior.getStatus(),
                        prior.getServerSequence(),
                        currentRev,
                        true,
                        List.of(),
                        prior.getErrorMessage()
                ));
                continue;
            }

            SyncDtos.OperationAck ack = processNewOperation(userId, request.clientId(), request.workspaceId(), item);
            acks.add(ack);
            opsProcessedCounter.increment();

            if (ack.serverSequence() != null && ack.serverSequence() > latestSeq) {
                latestSeq = ack.serverSequence();
            }
            if (ack.status() == OperationStatus.CONFLICT) {
                conflictCount++;
                opsConflictCounter.increment();
                eventPublisher.publish(request.workspaceId(), "CONFLICT_DETECTED", item.entityId(), latestSeq);
            } else if (ack.status() == OperationStatus.ACCEPTED || ack.status() == OperationStatus.MERGED) {
                eventPublisher.publish(request.workspaceId(), "OPERATION_ACCEPTED", item.entityId(), latestSeq);
                eventPublisher.publish(request.workspaceId(), "DOCUMENT_UPDATED", item.entityId(), latestSeq);
            }
        }

        upsertSyncSession(request.clientId(), request.workspaceId(), latestSeq, SyncSessionStatus.ACTIVE);
        eventPublisher.publish(request.workspaceId(), "SYNC_COMPLETED", null, latestSeq);

        log.info("Sync push processed: workspace={} client={} ops={} conflicts={} seq={}",
                request.workspaceId(), request.clientId(), acks.size(), conflictCount, latestSeq);

        return new SyncDtos.PushResponse(acks, latestSeq, acks.size(), conflictCount);
    }

    private SyncDtos.OperationAck processNewOperation(
            UUID userId,
            UUID clientId,
            UUID workspaceId,
            SyncDtos.PushOperationItem item
    ) {
        Map<String, String> fields = item.modifiedFields() != null ? item.modifiedFields() : Map.of();
        String payloadJson = serializePayload(fields);

        if (item.operationType() == OperationType.CREATE) {
            if (documentRepository.existsById(item.entityId())) {
                Operation rejected = new Operation(
                        UUID.randomUUID(), item.operationId(), clientId, item.entityId(), workspaceId,
                        item.baseRevision(), item.operationType(), payloadJson,
                        OperationStatus.REJECTED, null, "Document already exists", item.createdAt()
                );
                operationRepository.save(rejected);
                return new SyncDtos.OperationAck(
                        item.operationId(), item.entityId(), OperationStatus.REJECTED,
                        null, 0L, false, List.of(), "Document already exists"
                );
            }

            Document doc = new Document(
                    item.entityId(),
                    workspaceId,
                    fields.getOrDefault("title", "Untitled Document"),
                    fields.getOrDefault("description", ""),
                    fields.getOrDefault("content", "")
            );
            documentRepository.save(doc);

            for (String field : TRACKED_FIELDS) {
                fieldVersionRepository.save(new FieldVersion(
                        UUID.randomUUID(), doc.getId(), field, 1L, item.operationId()
                ));
            }

            long seq = operationRepository.nextServerSequence();
            Operation op = new Operation(
                    UUID.randomUUID(), item.operationId(), clientId, item.entityId(), workspaceId,
                    item.baseRevision(), OperationType.CREATE, payloadJson,
                    OperationStatus.ACCEPTED, seq, null, item.createdAt()
            );
            operationRepository.save(op);
            auditService.record(userId, workspaceId, "SYNC_DOCUMENT_CREATED", doc.getId(), "seq=" + seq);
            return new SyncDtos.OperationAck(
                    item.operationId(), item.entityId(), OperationStatus.ACCEPTED,
                    seq, doc.getCurrentRevision(), false, List.of(), null
            );
        }

        Optional<Document> docOpt = documentRepository.findById(item.entityId());
        if (docOpt.isEmpty() || !docOpt.get().getWorkspaceId().equals(workspaceId)) {
            Operation rejected = new Operation(
                    UUID.randomUUID(), item.operationId(), clientId, item.entityId(), workspaceId,
                    item.baseRevision(), item.operationType(), payloadJson,
                    OperationStatus.REJECTED, null, "Document not found in workspace", item.createdAt()
            );
            operationRepository.save(rejected);
            return new SyncDtos.OperationAck(
                    item.operationId(), item.entityId(), OperationStatus.REJECTED,
                    null, 0L, false, List.of(), "Document not found in workspace"
            );
        }

        Document doc = docOpt.get();
        if (item.operationType() == OperationType.DELETE) {
            doc.setDeleted(true);
            doc.setCurrentRevision(doc.getCurrentRevision() + 1);
            documentRepository.save(doc);

            long seq = operationRepository.nextServerSequence();
            Operation op = new Operation(
                    UUID.randomUUID(), item.operationId(), clientId, item.entityId(), workspaceId,
                    item.baseRevision(), OperationType.DELETE, payloadJson,
                    OperationStatus.ACCEPTED, seq, null, item.createdAt()
            );
            operationRepository.save(op);
            return new SyncDtos.OperationAck(
                    item.operationId(), item.entityId(), OperationStatus.ACCEPTED,
                    seq, doc.getCurrentRevision(), false, List.of(), null
            );
        }

        ConflictResolutionEngine.ApplyResult result = conflictEngine.applyUpdate(
                doc, item.operationId(), item.baseRevision(), fields
        );
        long seq = operationRepository.nextServerSequence();
        Operation op = new Operation(
                UUID.randomUUID(), item.operationId(), clientId, item.entityId(), workspaceId,
                item.baseRevision(), OperationType.UPDATE, payloadJson,
                result.status(), seq, null, item.createdAt()
        );
        operationRepository.save(op);

        return new SyncDtos.OperationAck(
                item.operationId(), item.entityId(), result.status(),
                seq, result.resultingRevision(), false, result.conflictIds(), null
        );
    }

    @Transactional
    public SyncDtos.PullResponse pull(UUID userId, UUID workspaceId, UUID clientId, long sinceSequence) {
        workspaceService.requireMember(workspaceId, userId);

        List<Operation> newOps = operationRepository
                .findByWorkspaceIdAndServerSequenceGreaterThanOrderByServerSequenceAsc(workspaceId, sinceSequence);

        long currentServerSeq = operationRepository.findMaxServerSequenceByWorkspaceId(workspaceId);

        // Return full current documents in workspace on initial sync (sinceSequence == 0)
        // or all documents touched by newOps on incremental sync
        List<DocumentDtos.DocumentResponse> docs;
        if (sinceSequence == 0L) {
            docs = documentRepository.findByWorkspaceIdOrderByUpdatedAtDesc(workspaceId).stream()
                    .map(documentService::toDto)
                    .toList();
        } else {
            Set<UUID> touchedIds = new LinkedHashSet<>();
            for (Operation op : newOps) {
                touchedIds.add(op.getEntityId());
            }
            docs = touchedIds.isEmpty()
                    ? List.of()
                    : documentRepository.findAllById(touchedIds).stream()
                            .map(documentService::toDto)
                            .toList();
        }

        List<ConflictDtos.ConflictResponse> openConflicts =
                conflictEngine.listConflicts(workspaceId, userId, ConflictStatus.OPEN);

        if (clientId != null) {
            upsertSyncSession(clientId, workspaceId, currentServerSeq, SyncSessionStatus.IDLE);
        }

        return new SyncDtos.PullResponse(
                workspaceId,
                sinceSequence,
                currentServerSeq,
                newOps.stream().map(this::toHistoryItem).toList(),
                docs,
                openConflicts,
                Instant.now()
        );
    }

    @Transactional(readOnly = true)
    public SyncDtos.SyncStatusResponse getStatus(UUID userId, UUID workspaceId) {
        workspaceService.requireMember(workspaceId, userId);

        long totalDocs = documentRepository.countByWorkspaceIdAndDeletedFalse(workspaceId);
        long connectedDevices = deviceRepository.findByUserIdOrderByLastSeenAtDesc(userId).size();
        long totalOps = operationRepository.countByWorkspaceId(workspaceId);
        long acceptedOps = operationRepository.countByWorkspaceIdAndStatus(workspaceId, OperationStatus.ACCEPTED);
        long mergedOps = operationRepository.countByWorkspaceIdAndStatus(workspaceId, OperationStatus.MERGED);
        long conflictOps = operationRepository.countByWorkspaceIdAndStatus(workspaceId, OperationStatus.CONFLICT);
        long rejectedOps = operationRepository.countByWorkspaceIdAndStatus(workspaceId, OperationStatus.REJECTED);
        long openConflicts = conflictRepository.countByWorkspaceIdAndStatus(workspaceId, ConflictStatus.OPEN);
        long currentSeq = operationRepository.findMaxServerSequenceByWorkspaceId(workspaceId);

        Instant lastSyncAt = syncSessionRepository.findByWorkspaceIdOrderByLastSyncAtDesc(workspaceId)
                .stream()
                .map(SyncSession::getLastSyncAt)
                .findFirst()
                .orElse(null);

        List<SyncDtos.OperationHistoryItem> recent = operationRepository
                .findByWorkspaceIdOrderByProcessedAtDesc(workspaceId, PageRequest.of(0, 15))
                .getContent()
                .stream()
                .map(this::toHistoryItem)
                .toList();

        return new SyncDtos.SyncStatusResponse(
                workspaceId,
                totalDocs,
                connectedDevices,
                totalOps,
                acceptedOps,
                mergedOps,
                conflictOps,
                rejectedOps,
                openConflicts,
                currentSeq,
                lastSyncAt,
                recent
        );
    }

    @Transactional(readOnly = true)
    public Page<SyncDtos.OperationHistoryItem> getHistory(
            UUID userId,
            UUID workspaceId,
            OperationStatus status,
            Pageable pageable
    ) {
        workspaceService.requireMember(workspaceId, userId);
        Page<Operation> page = status != null
                ? operationRepository.findByWorkspaceIdAndStatusOrderByProcessedAtDesc(workspaceId, status, pageable)
                : operationRepository.findByWorkspaceIdOrderByProcessedAtDesc(workspaceId, pageable);
        return page.map(this::toHistoryItem);
    }

    private void upsertSyncSession(UUID clientId, UUID workspaceId, long seq, SyncSessionStatus status) {
        SyncSession session = syncSessionRepository.findByClientIdAndWorkspaceId(clientId, workspaceId)
                .orElseGet(() -> new SyncSession(UUID.randomUUID(), clientId, workspaceId, seq, status));
        if (seq > session.getLastServerSequence()) {
            session.setLastServerSequence(seq);
        } else {
            session.setLastSyncAt(Instant.now());
        }
        session.setStatus(status);
        syncSessionRepository.save(session);
    }

    private SyncDtos.OperationHistoryItem toHistoryItem(Operation op) {
        return new SyncDtos.OperationHistoryItem(
                op.getId(),
                op.getOperationId(),
                op.getClientId(),
                op.getEntityId(),
                op.getWorkspaceId(),
                op.getBaseRevision(),
                op.getOperationType(),
                op.getPayload(),
                op.getStatus(),
                op.getServerSequence(),
                op.getErrorMessage(),
                op.getCreatedAt(),
                op.getProcessedAt()
        );
    }

    private String serializePayload(Map<String, String> fields) {
        try {
            return objectMapper.writeValueAsString(fields);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to serialize payload", e);
        }
    }
}
