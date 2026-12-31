package com.revcheck.quotation;

import com.revcheck.quotation.entity.Quotation;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface QuotationRepository extends JpaRepository<Quotation, UUID>, org.springframework.data.jpa.repository.JpaSpecificationExecutor<Quotation> {
    Page<Quotation> findByOrganizationIdOrderByCreatedAtDesc(UUID org, Pageable pageable);
    Optional<Quotation> findByOrganizationIdAndNumberIgnoreCase(UUID org, String number);
    List<Quotation> findByOrganizationIdAndCustomerIdOrderByCreatedAtDesc(UUID org, UUID customerId);

    @Query("select count(q) from Quotation q where q.organizationId = :org and q.status in ('SENT','APPROVED','CUSTOMER_ACCEPTED')")
    long countActive(@Param("org") UUID org);
}
