package com.syncforge.document;

import com.syncforge.audit.AuditService;
import com.syncforge.common.DomainExceptions.ResourceNotFoundException;
import com.syncforge.conflict.FieldVersion;
import com.syncforge.conflict.FieldVersionRepository;
import com.syncforge.workspace.WorkspaceService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class DocumentService {

    private static final List<String> TRACKED_FIELDS = List.of("title", "description", "content");

    private final DocumentRepository documentRepository;
    private final FieldVersionRepository fieldVersionRepository;
    private final WorkspaceService workspaceService;
    private final AuditService auditService;

    public DocumentService(
            DocumentRepository documentRepository,
            FieldVersionRepository fieldVersionRepository,
            WorkspaceService workspaceService,
            AuditService auditService
    ) {
        this.documentRepository = documentRepository;
        this.fieldVersionRepository = fieldVersionRepository;
        this.workspaceService = workspaceService;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public List<DocumentDtos.DocumentResponse> listDocuments(UUID workspaceId, UUID userId) {
        workspaceService.requireMember(workspaceId, userId);
        return documentRepository.findByWorkspaceIdAndDeletedFalseOrderByUpdatedAtDesc(workspaceId)
                .stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public DocumentDtos.DocumentResponse createDocument(
            UUID workspaceId,
            UUID userId,
            DocumentDtos.CreateDocumentRequest request
    ) {
        workspaceService.requireWriteAccess(workspaceId, userId);
        UUID docId = request.id() != null ? request.id() : UUID.randomUUID();
        Document doc = new Document(
                docId,
                workspaceId,
                request.title().trim(),
                request.description(),
                request.content()
        );
        documentRepository.save(doc);

        UUID initOpId = UUID.randomUUID();
        for (String field : TRACKED_FIELDS) {
            fieldVersionRepository.save(new FieldVersion(UUID.randomUUID(), doc.getId(), field, 1L, initOpId));
        }

        auditService.record(userId, workspaceId, "DOCUMENT_CREATED", doc.getId(), doc.getTitle());
        return toDto(doc);
    }

    @Transactional(readOnly = true)
    public DocumentDtos.DocumentResponse getDocument(UUID documentId, UUID userId) {
        Document doc = documentRepository.findById(documentId)
                .orElseThrow(() -> new ResourceNotFoundException("Document not found"));
        workspaceService.requireMember(doc.getWorkspaceId(), userId);
        return toDto(doc);
    }

    @Transactional
    public DocumentDtos.DocumentResponse patchDocument(
            UUID documentId,
            UUID userId,
            DocumentDtos.UpdateDocumentRequest request
    ) {
        Document doc = documentRepository.findById(documentId)
                .orElseThrow(() -> new ResourceNotFoundException("Document not found"));
        workspaceService.requireWriteAccess(doc.getWorkspaceId(), userId);

        long nextRev = doc.getCurrentRevision() + 1;
        UUID opId = UUID.randomUUID();

        if (request.title() != null) {
            doc.setTitle(request.title());
            upsertFieldVersion(doc.getId(), "title", nextRev, opId);
        }
        if (request.description() != null) {
            doc.setDescription(request.description());
            upsertFieldVersion(doc.getId(), "description", nextRev, opId);
        }
        if (request.content() != null) {
            doc.setContent(request.content());
            upsertFieldVersion(doc.getId(), "content", nextRev, opId);
        }

        doc.setCurrentRevision(nextRev);
        documentRepository.save(doc);
        auditService.record(userId, doc.getWorkspaceId(), "DOCUMENT_PATCHED", doc.getId(), "rev=" + nextRev);
        return toDto(doc);
    }

    @Transactional
    public void deleteDocument(UUID documentId, UUID userId) {
        Document doc = documentRepository.findById(documentId)
                .orElseThrow(() -> new ResourceNotFoundException("Document not found"));
        workspaceService.requireWriteAccess(doc.getWorkspaceId(), userId);

        doc.setDeleted(true);
        doc.setCurrentRevision(doc.getCurrentRevision() + 1);
        documentRepository.save(doc);
        auditService.record(userId, doc.getWorkspaceId(), "DOCUMENT_DELETED", doc.getId(), doc.getTitle());
    }

    private void upsertFieldVersion(UUID docId, String fieldName, long revision, UUID opId) {
        FieldVersion fv = fieldVersionRepository.findByDocumentIdAndFieldName(docId, fieldName)
                .orElseGet(() -> new FieldVersion(UUID.randomUUID(), docId, fieldName, revision, opId));
        fv.setRevision(revision);
        fv.setLastOperationId(opId);
        fieldVersionRepository.save(fv);
    }

    public DocumentDtos.DocumentResponse toDto(Document doc) {
        Map<String, Long> fieldRevs = new LinkedHashMap<>();
        for (FieldVersion fv : fieldVersionRepository.findByDocumentId(doc.getId())) {
            fieldRevs.put(fv.getFieldName(), fv.getRevision());
        }
        return new DocumentDtos.DocumentResponse(
                doc.getId(),
                doc.getWorkspaceId(),
                doc.getTitle(),
                doc.getDescription(),
                doc.getContent(),
                doc.getCurrentRevision(),
                doc.isDeleted(),
                fieldRevs,
                doc.getCreatedAt(),
                doc.getUpdatedAt()
        );
    }
}
