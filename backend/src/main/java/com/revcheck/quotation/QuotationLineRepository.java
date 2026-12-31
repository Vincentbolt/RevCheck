package com.revcheck.quotation;

import com.revcheck.quotation.entity.QuotationLine;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface QuotationLineRepository extends JpaRepository<QuotationLine, UUID> {
    List<QuotationLine> findByQuotationVersionIdOrderBySortOrderAsc(UUID versionId);
    void deleteByQuotationVersionId(UUID versionId);
}
