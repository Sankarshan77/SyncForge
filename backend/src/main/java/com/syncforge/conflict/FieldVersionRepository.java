package com.syncforge.conflict;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface FieldVersionRepository extends JpaRepository<FieldVersion, UUID> {
    List<FieldVersion> findByDocumentId(UUID documentId);
    Optional<FieldVersion> findByDocumentIdAndFieldName(UUID documentId, String fieldName);
}
