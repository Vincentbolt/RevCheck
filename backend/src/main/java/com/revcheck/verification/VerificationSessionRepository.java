package com.revcheck.verification;

import com.revcheck.verification.entity.VerificationSession;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface VerificationSessionRepository extends JpaRepository<VerificationSession, UUID> {
    List<VerificationSession> findByPurchaseOrderIdOrderByCreatedAtDesc(UUID purchaseOrderId);
    Optional<VerificationSession> findTopByPurchaseOrderIdOrderByCreatedAtDesc(UUID purchaseOrderId);
    List<VerificationSession> findByOrganizationIdAndStatus(UUID org, String status);
}
