package com.syncforge.document;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface DocumentRepository extends JpaRepository<Document, UUID> {
    List<Document> findByWorkspaceIdAndDeletedFalseOrderByUpdatedAtDesc(UUID workspaceId);
    List<Document> findByWorkspaceIdOrderByUpdatedAtDesc(UUID workspaceId);
    long countByWorkspaceIdAndDeletedFalse(UUID workspaceId);
}
