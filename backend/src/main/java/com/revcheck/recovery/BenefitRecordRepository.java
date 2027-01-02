package com.revcheck.recovery;

import com.revcheck.recovery.entity.BenefitRecord;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public interface BenefitRecordRepository extends JpaRepository<BenefitRecord, UUID> {
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    java.util.Optional<BenefitRecord> findByOrganizationIdAndId(UUID org, UUID id);
    boolean existsByOrganizationIdAndEvidenceRefAndStatus(UUID org, String ref, String status);

    Page<BenefitRecord> findByOrganizationIdOrderByCreatedAtDesc(UUID org, Pageable pageable);
    List<BenefitRecord> findByOrganizationIdAndStatus(UUID org, String status);

    @Query("select coalesce(sum(b.amount),0) from BenefitRecord b where b.organizationId = :org and b.status = 'VERIFIED' and b.type = :type")
    BigDecimal verifiedByType(UUID org, String type);

    @Query("select coalesce(sum(b.hoursSaved),0) from BenefitRecord b where b.organizationId = :org and b.status = 'VERIFIED'")
    BigDecimal verifiedHours(UUID org);
}
