package com.syncforge.conflict;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ConflictRepository extends JpaRepository<Conflict, UUID> {
    List<Conflict> findByWorkspaceIdAndStatusOrderByCreatedAtDesc(UUID workspaceId, ConflictStatus status);
    Page<Conflict> findByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId, Pageable pageable);
    long countByWorkspaceIdAndStatus(UUID workspaceId, ConflictStatus status);
}
