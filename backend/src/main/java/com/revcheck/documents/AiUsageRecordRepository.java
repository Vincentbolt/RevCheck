package com.revcheck.documents;

import com.revcheck.documents.entity.AiUsageRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.math.BigDecimal;
import java.util.UUID;

public interface AiUsageRecordRepository extends JpaRepository<AiUsageRecord, UUID> {
    @Query("select coalesce(sum(a.tokensIn + a.tokensOut), 0) from AiUsageRecord a where a.organizationId = :org")
    long totalTokens(UUID org);

    @Query("select coalesce(sum(a.costUsd), 0) from AiUsageRecord a where a.organizationId = :org")
    BigDecimal totalCost(UUID org);

    long countByOrganizationIdAndSuccessTrue(UUID org);
    long countByOrganizationId(UUID org);
}
