package com.revcheck.verification;

import com.revcheck.verification.entity.ProfitabilitySnapshot;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProfitabilitySnapshotRepository extends JpaRepository<ProfitabilitySnapshot, UUID> {
    List<ProfitabilitySnapshot> findByPurchaseOrderIdOrderByCreatedAtDesc(UUID purchaseOrderId);
    Optional<ProfitabilitySnapshot> findTopByPurchaseOrderIdAndSnapshotTypeOrderByCreatedAtDesc(UUID purchaseOrderId, String type);
}
