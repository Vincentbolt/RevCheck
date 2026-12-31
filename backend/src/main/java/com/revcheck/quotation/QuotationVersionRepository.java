package com.revcheck.quotation;

import com.revcheck.quotation.entity.QuotationVersion;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface QuotationVersionRepository extends JpaRepository<QuotationVersion, UUID> {
    List<QuotationVersion> findByQuotationIdOrderByVersionDesc(UUID quotationId);
    Optional<QuotationVersion> findByQuotationIdAndVersion(UUID quotationId, int version);
    Optional<QuotationVersion> findTopByQuotationIdOrderByVersionDesc(UUID quotationId);
}
