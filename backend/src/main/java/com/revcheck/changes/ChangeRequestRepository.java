package com.revcheck.changes;

import com.revcheck.changes.entity.ChangeRequest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public interface ChangeRequestRepository extends JpaRepository<ChangeRequest, UUID>, org.springframework.data.jpa.repository.JpaSpecificationExecutor<ChangeRequest> {
    List<ChangeRequest> findByOrganizationIdAndPurchaseOrderId(UUID org, UUID purchaseOrderId);
    Page<ChangeRequest> findByOrganizationIdOrderByCreatedAtDesc(UUID org, Pageable pageable);
    Page<ChangeRequest> findByOrganizationIdAndStatusOrderByCreatedAtDesc(UUID org, String status, Pageable pageable);
    List<ChangeRequest> findByOrganizationIdAndStatusIn(UUID org, List<String> statuses);
    List<ChangeRequest> findByOrganizationIdAndCustomerIdOrderByCreatedAtDesc(UUID org, UUID customerId);
    long countByOrganizationIdAndStatusIn(UUID org, List<String> statuses);

    @org.springframework.data.jpa.repository.Query("select coalesce(sum(c.additionalCost),0) from ChangeRequest c where c.organizationId = :org and c.status in ('APPROVED','IMPLEMENTED') and c.invoiceId is null")
    BigDecimal approvedUnbilled(@org.springframework.data.repository.query.Param("org") UUID org);
}
