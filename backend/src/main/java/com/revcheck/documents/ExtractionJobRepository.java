package com.revcheck.documents;

import com.revcheck.documents.entity.ExtractionJob;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ExtractionJobRepository extends JpaRepository<ExtractionJob, UUID> {
    List<ExtractionJob> findByDocumentIdOrderByCreatedAtDesc(UUID documentId);
    Optional<ExtractionJob> findTopByDocumentIdOrderByCreatedAtDesc(UUID documentId);
    List<ExtractionJob> findByStatus(String status);
}
