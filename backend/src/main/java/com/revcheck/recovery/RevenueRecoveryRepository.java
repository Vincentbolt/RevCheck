package com.revcheck.recovery;

import com.revcheck.recovery.entity.RevenueRecovery;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public interface RevenueRecoveryRepository extends JpaRepository<RevenueRecovery, UUID> {
    Page<RevenueRecovery> findByOrganizationIdOrderByCreatedAtDesc(UUID org, Pageable pageable);
    Page<RevenueRecovery> findByOrganizationIdAndStatusOrderByCreatedAtDesc(UUID org, String status, Pageable pageable);
    List<RevenueRecovery> findByOrganizationIdAndStatusIn(UUID org, List<String> statuses);
    List<RevenueRecovery> findByOrganizationIdAndPurchaseOrderId(UUID org, UUID purchaseOrderId);
    List<RevenueRecovery> findByChangeRequestId(UUID changeRequestId);

    @org.springframework.data.jpa.repository.Query("select coalesce(sum(r.amount),0) from RevenueRecovery r where r.organizationId = :org and r.status in ('PENDING','PROPOSED','APPROVED')")
    BigDecimal unbilled(@org.springframework.data.repository.query.Param("org") UUID org);

    @org.springframework.data.jpa.repository.Query("select coalesce(sum(r.amount),0) from RevenueRecovery r where r.organizationId = :org and r.status = 'PAID'")
    BigDecimal recoveredPaid(@org.springframework.data.repository.query.Param("org") UUID org);
}
