package com.revcheck.verification;

import com.revcheck.verification.entity.Discrepancy;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public interface DiscrepancyRepository extends JpaRepository<Discrepancy, UUID>, org.springframework.data.jpa.repository.JpaSpecificationExecutor<Discrepancy> {
    @Query("select distinct d.fieldName from Discrepancy d where d.organizationId = :org order by d.fieldName")
    List<String> fieldsFor(@Param("org") UUID org);

    List<Discrepancy> findByPurchaseOrderIdOrderByCreatedAtAsc(UUID purchaseOrderId);
    Page<Discrepancy> findByOrganizationIdOrderByCreatedAtDesc(UUID org, Pageable pageable);
    Page<Discrepancy> findByOrganizationIdAndStatusOrderByCreatedAtDesc(UUID org, String status, Pageable pageable);
    List<Discrepancy> findByAssignedToAndStatusInOrderByCreatedAtDesc(UUID userId, List<String> statuses);

    @Query("select count(d) from Discrepancy d where d.purchaseOrderId = :po and d.severity = 'CRITICAL' and d.status not in ('RESOLVED','REJECTED','ACCEPTED','SUPERSEDED')")
    long openCritical(@Param("po") UUID po);

    @Query("select count(d) from Discrepancy d where d.purchaseOrderId = :po and d.status not in ('RESOLVED','REJECTED','ACCEPTED','SUPERSEDED')")
    long openCount(@Param("po") UUID po);

    @Query("select coalesce(sum(d.financialImpact),0) from Discrepancy d where d.organizationId = :org and d.status not in ('RESOLVED','REJECTED','ACCEPTED','SUPERSEDED')")
    BigDecimal openExposure(@Param("org") UUID org);
}
