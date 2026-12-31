package com.revcheck.documents;

import com.revcheck.documents.entity.AiCorrection;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AiCorrectionRepository extends JpaRepository<AiCorrection, java.util.UUID> {
}
