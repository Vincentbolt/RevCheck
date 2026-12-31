package com.revcheck.recovery;

import com.revcheck.recovery.entity.Invoice;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface InvoiceRepository extends JpaRepository<Invoice, UUID>, org.springframework.data.jpa.repository.JpaSpecificationExecutor<Invoice> {
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    Optional<Invoice> findByOrganizationIdAndId(UUID organizationId, UUID id);

    Page<Invoice> findByOrganizationIdOrderByCreatedAtDesc(UUID org, Pageable pageable);
    List<Invoice> findByOrganizationIdAndPurchaseOrderId(UUID org, UUID purchaseOrderId);
    Optional<Invoice> findByOrganizationIdAndNumberIgnoreCase(UUID org, String number);
    long countByOrganizationIdAndStatus(UUID org, String status);
    long countByOrganizationId(UUID org);
}
