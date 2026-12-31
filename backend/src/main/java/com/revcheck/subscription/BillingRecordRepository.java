package com.revcheck.subscription;

import com.revcheck.subscription.entity.BillingRecord;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface BillingRecordRepository extends JpaRepository<BillingRecord, UUID> {
    List<BillingRecord> findByOrganizationIdOrderByCreatedAtDesc(UUID org);
    List<BillingRecord> findByOrganizationIdAndStatus(UUID org, String status);
    long countByOrganizationIdAndStatus(UUID org, String status);
    List<BillingRecord> findByStatus(String status);
}
