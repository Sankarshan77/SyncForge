package com.syncforge.operation;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface OperationRepository extends JpaRepository<Operation, UUID> {
    Optional<Operation> findByOperationId(UUID operationId);

    List<Operation> findByWorkspaceIdAndServerSequenceGreaterThanOrderByServerSequenceAsc(
            UUID workspaceId,
            long sinceSequence
    );

    Page<Operation> findByWorkspaceIdOrderByProcessedAtDesc(UUID workspaceId, Pageable pageable);

    Page<Operation> findByWorkspaceIdAndStatusOrderByProcessedAtDesc(
            UUID workspaceId,
            OperationStatus status,
            Pageable pageable
    );

    long countByWorkspaceId(UUID workspaceId);
    long countByWorkspaceIdAndStatus(UUID workspaceId, OperationStatus status);

    @Query(value = "SELECT COALESCE(MAX(server_sequence), 0) FROM operations WHERE workspace_id = :workspaceId", nativeQuery = true)
    long findMaxServerSequenceByWorkspaceId(UUID workspaceId);

    @Query(value = "SELECT nextval('server_sequence_seq')", nativeQuery = true)
    long nextServerSequence();
}
