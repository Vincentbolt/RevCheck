package com.revcheck.documents;

import com.revcheck.documents.entity.ExtractedField;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ExtractedFieldRepository extends JpaRepository<ExtractedField, UUID> {
    List<ExtractedField> findByExtractionJobIdOrderByFieldName(UUID jobId);
}
