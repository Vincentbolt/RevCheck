package com.revcheck.verification;

import com.revcheck.verification.entity.DiscrepancyEvent;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface DiscrepancyEventRepository extends JpaRepository<DiscrepancyEvent, UUID> {
    List<DiscrepancyEvent> findByDiscrepancyIdOrderByCreatedAtAsc(UUID discrepancyId);
}
