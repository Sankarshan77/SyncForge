package com.syncforge.conflict;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.syncforge.audit.AuditService;
import com.syncforge.common.DomainExceptions.BadRequestException;
import com.syncforge.common.DomainExceptions.ConflictException;
import com.syncforge.common.DomainExceptions.ResourceNotFoundException;
import com.syncforge.document.Document;
import com.syncforge.document.DocumentRepository;
import com.syncforge.operation.Operation;
import com.syncforge.operation.OperationRepository;
import com.syncforge.operation.OperationStatus;
import com.syncforge.operation.OperationType;
import com.syncforge.sync.SyncEventPublisher;
import com.syncforge.workspace.WorkspaceService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

@Service
public class ConflictResolutionEngine {

    private static final Set<String> TRACKED_FIELDS = Set.of("title", "description", "content");

    private final DocumentRepository documentRepository;
    private final FieldVersionRepository fieldVersionRepository;
    private final ConflictRepository conflictRepository;
    private final OperationRepository operationRepository;
    private final WorkspaceService workspaceService;
    private final AuditService auditService;
    private final SyncEventPublisher eventPublisher;
    private final ObjectMapper objectMapper;

    public ConflictResolutionEngine(
            DocumentRepository documentRepository,
            FieldVersionRepository fieldVersionRepository,
            ConflictRepository conflictRepository,
            OperationRepository operationRepository,
            WorkspaceService workspaceService,
            AuditService auditService,
            SyncEventPublisher eventPublisher,
            ObjectMapper objectMapper
    ) {
        this.documentRepository = documentRepository;
        this.fieldVersionRepository = fieldVersionRepository;
        this.conflictRepository = conflictRepository;
        this.operationRepository = operationRepository;
        this.workspaceService = workspaceService;
        this.auditService = auditService;
        this.eventPublisher = eventPublisher;
        this.objectMapper = objectMapper;
    }

    public record ApplyResult(
            OperationStatus status,
            long resultingRevision,
            List<UUID> conflictIds
    ) {}

    @Transactional
    public ApplyResult applyUpdate(
            Document doc,
            UUID operationId,
            long baseRevision,
            Map<String, String> modifiedFields
    ) {
        if (modifiedFields == null || modifiedFields.isEmpty()) {
            throw new BadRequestException("UPDATE operation must include at least one modified field");
        }

        long currentDocRev = doc.getCurrentRevision();
        long nextDocRev = currentDocRev + 1;
        boolean appliedAny = false;
        List<UUID> conflictIds = new ArrayList<>();
        List<FieldVersion> updatedVersions = new ArrayList<>();

        for (Map.Entry<String, String> entry : modifiedFields.entrySet()) {
            String field = entry.getKey();
            if (!TRACKED_FIELDS.contains(field)) {
                throw new BadRequestException("Unsupported document field: " + field);
            }
            String newValue = entry.getValue() != null ? entry.getValue() : "";
            String currentServerVal = readField(doc, field);

            FieldVersion fv = fieldVersionRepository.findByDocumentIdAndFieldName(doc.getId(), field)
                    .orElse(null);
            long fieldRev = fv != null ? fv.getRevision() : 0L;

            if (baseRevision >= fieldRev) {
                writeField(doc, field, newValue);
                FieldVersion toSave = fv != null
                        ? fv
                        : new FieldVersion(UUID.randomUUID(), doc.getId(), field, nextDocRev, operationId);
                toSave.setRevision(nextDocRev);
                toSave.setLastOperationId(operationId);
                updatedVersions.add(toSave);
                appliedAny = true;
            } else if (!Objects.equals(currentServerVal, newValue)) {
                Conflict conflict = new Conflict(
                        UUID.randomUUID(),
                        doc.getId(),
                        doc.getWorkspaceId(),
                        field,
                        newValue,
                        currentServerVal,
                        operationId,
                        fv != null ? fv.getLastOperationId() : null,
                        baseRevision,
                        currentDocRev
                );
                conflictRepository.save(conflict);
                conflictIds.add(conflict.getId());
            }
        }

        if (appliedAny) {
            doc.setCurrentRevision(nextDocRev);
            documentRepository.save(doc);
            fieldVersionRepository.saveAll(updatedVersions);
        }

        OperationStatus status;
        if (!conflictIds.isEmpty()) {
            status = OperationStatus.CONFLICT;
        } else if (baseRevision < currentDocRev) {
            status = OperationStatus.MERGED;
        } else {
            status = OperationStatus.ACCEPTED;
        }

        return new ApplyResult(status, doc.getCurrentRevision(), conflictIds);
    }

    @Transactional
    public ConflictDtos.ConflictResponse resolveConflict(
            UUID conflictId,
            UUID userId,
            ConflictDtos.ResolveConflictRequest request
    ) {
        Conflict conflict = conflictRepository.findById(conflictId)
                .orElseThrow(() -> new ResourceNotFoundException("Conflict not found"));

        workspaceService.requireWriteAccess(conflict.getWorkspaceId(), userId);

        if (conflict.getStatus() == ConflictStatus.RESOLVED) {
            throw new ConflictException("Conflict is already resolved");
        }

        String resolvedValue = switch (request.resolution()) {
            case KEEP_LOCAL -> conflict.getLocalValue();
            case KEEP_SERVER -> conflict.getServerValue();
            case MANUAL_MERGE -> {
                if (request.resolvedValue() == null) {
                    throw new BadRequestException("resolvedValue is required for MANUAL_MERGE");
                }
                yield request.resolvedValue();
            }
        };

        Document doc = documentRepository.findById(conflict.getDocumentId())
                .orElseThrow(() -> new ResourceNotFoundException("Document not found"));

        long nextRev = doc.getCurrentRevision() + 1;
        UUID resolutionOpId = UUID.randomUUID();
        writeField(doc, conflict.getFieldName(), resolvedValue != null ? resolvedValue : "");
        doc.setCurrentRevision(nextRev);
        documentRepository.save(doc);

        FieldVersion fv = fieldVersionRepository.findByDocumentIdAndFieldName(doc.getId(), conflict.getFieldName())
                .orElseGet(() -> new FieldVersion(UUID.randomUUID(), doc.getId(), conflict.getFieldName(), nextRev, resolutionOpId));
        fv.setRevision(nextRev);
        fv.setLastOperationId(resolutionOpId);
        fieldVersionRepository.save(fv);

        long seq = operationRepository.nextServerSequence();
        String payloadJson = serializeFields(Map.of(conflict.getFieldName(), resolvedValue != null ? resolvedValue : ""));
        Operation resolutionOp = new Operation(
                UUID.randomUUID(),
                resolutionOpId,
                userId,
                doc.getId(),
                doc.getWorkspaceId(),
                doc.getCurrentRevision() - 1,
                OperationType.UPDATE,
                payloadJson,
                OperationStatus.ACCEPTED,
                seq,
                null,
                Instant.now()
        );
        operationRepository.save(resolutionOp);

        conflict.resolve(request.resolution(), resolvedValue, userId);
        conflictRepository.save(conflict);

        auditService.record(
                userId,
                conflict.getWorkspaceId(),
                "CONFLICT_RESOLVED",
                conflict.getId(),
                request.resolution().name() + " on " + conflict.getFieldName()
        );

        eventPublisher.publish(conflict.getWorkspaceId(), "CONFLICT_RESOLVED", doc.getId(), seq);
        eventPublisher.publish(conflict.getWorkspaceId(), "DOCUMENT_UPDATED", doc.getId(), seq);

        return toDto(conflict, doc.getTitle());
    }

    @Transactional(readOnly = true)
    public List<ConflictDtos.ConflictResponse> listConflicts(UUID workspaceId, UUID userId, ConflictStatus status) {
        workspaceService.requireMember(workspaceId, userId);
        List<Conflict> conflicts = status != null
                ? conflictRepository.findByWorkspaceIdAndStatusOrderByCreatedAtDesc(workspaceId, status)
                : conflictRepository.findByWorkspaceIdOrderByCreatedAtDesc(workspaceId, org.springframework.data.domain.Pageable.unpaged()).getContent();

        Map<UUID, String> docTitles = new HashMap<>();
        documentRepository.findAllById(conflicts.stream().map(Conflict::getDocumentId).distinct().toList())
                .forEach(d -> docTitles.put(d.getId(), d.getTitle()));

        return conflicts.stream()
                .map(c -> toDto(c, docTitles.getOrDefault(c.getDocumentId(), "Untitled")))
                .toList();
    }

    public ConflictDtos.ConflictResponse toDto(Conflict c, String docTitle) {
        return new ConflictDtos.ConflictResponse(
                c.getId(),
                c.getDocumentId(),
                docTitle,
                c.getWorkspaceId(),
                c.getFieldName(),
                c.getLocalValue(),
                c.getServerValue(),
                c.getLocalOperationId(),
                c.getServerOperationId(),
                c.getBaseRevision(),
                c.getServerRevision(),
                c.getStatus(),
                c.getResolution(),
                c.getResolvedValue(),
                c.getResolvedBy(),
                c.getCreatedAt(),
                c.getResolvedAt()
        );
    }

    private String readField(Document doc, String field) {
        return switch (field) {
            case "title" -> doc.getTitle();
            case "description" -> doc.getDescription();
            case "content" -> doc.getContent();
            default -> throw new BadRequestException("Unknown field: " + field);
        };
    }

    private void writeField(Document doc, String field, String value) {
        switch (field) {
            case "title" -> doc.setTitle(value);
            case "description" -> doc.setDescription(value);
            case "content" -> doc.setContent(value);
            default -> throw new BadRequestException("Unknown field: " + field);
        }
    }

    private String serializeFields(Map<String, String> fields) {
        try {
            return objectMapper.writeValueAsString(fields);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to serialize operation payload", e);
        }
    }
}
