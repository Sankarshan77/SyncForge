package com.syncforge.document;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

public final class DocumentDtos {
    private DocumentDtos() {}

    public record CreateDocumentRequest(
            UUID id,
            @NotBlank @Size(max = 500) String title,
            String description,
            String content
    ) {}

    public record UpdateDocumentRequest(
            @Size(max = 500) String title,
            String description,
            String content
    ) {}

    public record DocumentResponse(
            UUID id,
            UUID workspaceId,
            String title,
            String description,
            String content,
            long currentRevision,
            boolean deleted,
            Map<String, Long> fieldRevisions,
            Instant createdAt,
            Instant updatedAt
    ) {}
}
