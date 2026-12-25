package com.syncforge.document;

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
@RequestMapping("/api/v1")
@Tag(name = "Documents", description = "Collaborative document management")
public class DocumentController {

    private final DocumentService documentService;

    public DocumentController(DocumentService documentService) {
        this.documentService = documentService;
    }

    @GetMapping("/workspaces/{workspaceId}/documents")
    @Operation(summary = "List active documents in a workspace")
    public ResponseEntity<List<DocumentDtos.DocumentResponse>> list(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @PathVariable UUID workspaceId
    ) {
        return ResponseEntity.ok(documentService.listDocuments(workspaceId, principal.userId()));
    }

    @PostMapping("/workspaces/{workspaceId}/documents")
    @Operation(summary = "Create a new document in a workspace")
    public ResponseEntity<DocumentDtos.DocumentResponse> create(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @PathVariable UUID workspaceId,
            @Valid @RequestBody DocumentDtos.CreateDocumentRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(documentService.createDocument(workspaceId, principal.userId(), request));
    }

    @GetMapping("/documents/{documentId}")
    @Operation(summary = "Get a single document by ID")
    public ResponseEntity<DocumentDtos.DocumentResponse> get(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @PathVariable UUID documentId
    ) {
        return ResponseEntity.ok(documentService.getDocument(documentId, principal.userId()));
    }

    @PatchMapping("/documents/{documentId}")
    @Operation(summary = "Directly patch a document (non-sync REST endpoint)")
    public ResponseEntity<DocumentDtos.DocumentResponse> patch(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @PathVariable UUID documentId,
            @Valid @RequestBody DocumentDtos.UpdateDocumentRequest request
    ) {
        return ResponseEntity.ok(documentService.patchDocument(documentId, principal.userId(), request));
    }

    @DeleteMapping("/documents/{documentId}")
    @Operation(summary = "Soft-delete a document")
    public ResponseEntity<Void> delete(
            @AuthenticationPrincipal AuthUserPrincipal principal,
            @PathVariable UUID documentId
    ) {
        documentService.deleteDocument(documentId, principal.userId());
        return ResponseEntity.noContent().build();
    }
}
