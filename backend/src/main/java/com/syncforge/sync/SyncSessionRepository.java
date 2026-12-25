package com.syncforge.sync;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SyncSessionRepository extends JpaRepository<SyncSession, UUID> {
    Optional<SyncSession> findByClientIdAndWorkspaceId(UUID clientId, UUID workspaceId);
    List<SyncSession> findByWorkspaceIdOrderByLastSyncAtDesc(UUID workspaceId);
}
