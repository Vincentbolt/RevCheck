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
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    Optional<BillingRecord> findLockedById(UUID id);
    @org.springframework.data.jpa.repository.Query("select distinct b.organizationId from BillingRecord b where b.status='PENDING' and b.type='SUBSCRIPTION' and b.enforceTerms=true and b.dueDate < ?1 and b.amount > 0")
    List<UUID> overdueOrganizations(java.time.LocalDate today);
    @org.springframework.data.jpa.repository.Query("select count(b)>0 from BillingRecord b where b.organizationId=?1 and b.status='PENDING' and b.type='SUBSCRIPTION' and b.enforceTerms=true and b.dueDate < ?2 and b.amount > 0")
    boolean hasOverdue(UUID org, java.time.LocalDate today);
    List<BillingRecord> findByStatus(String status);
}
