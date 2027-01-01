package com.revcheck.orders;

import com.revcheck.orders.entity.PurchaseOrder;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PurchaseOrderRepository extends JpaRepository<PurchaseOrder, UUID>, org.springframework.data.jpa.repository.JpaSpecificationExecutor<PurchaseOrder> {
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    Optional<PurchaseOrder> findByOrganizationIdAndId(UUID organizationId, UUID id);

    Page<PurchaseOrder> findByOrganizationIdOrderByReceivedAtDesc(UUID org, Pageable pageable);
    Optional<PurchaseOrder> findByOrganizationIdAndCustomerIdAndNumberIgnoreCaseAndRevisionLabel(UUID org, UUID customerId, String number, String label);
    List<PurchaseOrder> findByOrganizationIdAndCustomerIdOrderByReceivedAtDesc(UUID org, UUID customerId);
    List<PurchaseOrder> findByOrganizationIdAndQuotationId(UUID org, UUID quotationId);
    List<PurchaseOrder> findByOrganizationIdAndStatusIn(UUID org, List<String> statuses);
    List<PurchaseOrder> findByOrganizationIdAndVerificationStatus(UUID org, String status);
    long countByOrganizationId(UUID org);
    long countByOrganizationIdAndVerificationStatus(UUID org, String status);
    long countByOrganizationIdAndStatus(UUID org, String status);

    @Query("select count(p) from PurchaseOrder p where p.organizationId = :org and p.receivedAt >= :from")
    long countSince(@Param("org") UUID org, @Param("from") Instant from);
}
