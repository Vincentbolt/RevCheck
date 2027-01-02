package com.revcheck.financial;

import com.revcheck.common.exception.ApiException;
import com.revcheck.recovery.BenefitRecordRepository;
import com.revcheck.recovery.entity.BenefitRecord;
import com.revcheck.security.Role;
import com.revcheck.security.UserPrincipal;
import com.revcheck.subscription.BillingRecordRepository;
import com.revcheck.subscription.entity.BillingRecord;
import com.revcheck.verification.entity.Discrepancy;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Verified ROI. Discrepancies and approved changes create PENDING proposals automatically; only finance-verified
 * records count toward "verified revenue recovered / profit protected", so detected issues are never reported as savings.
 */
@Service
@RequiredArgsConstructor
public class BenefitService {
    private final BenefitRecordRepository records;
    private final BillingRecordRepository billing;
    private final org.springframework.jdbc.core.JdbcTemplate jdbc;

    public boolean needsCurrencyReview(UUID org) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
                select exists (select 1 from organizations o where o.id=? and (
                    exists (select 1 from purchase_orders p where p.organization_id=o.id and p.currency<>o.currency)
                    or exists (select 1 from billing_records b where b.organization_id=o.id and b.status='PAID' and b.currency<>o.currency)
                    or exists (select 1 from revenue_recoveries r where r.organization_id=o.id and r.currency<>o.currency)))
                """, Boolean.class, org));
    }

    @Transactional
    public BenefitRecord propose(UUID org, String type, BigDecimal amount, BigDecimal hours, String sourceType, UUID sourceId, String description) {
        amount = amount == null ? BigDecimal.ZERO : amount;
        hours = hours == null ? BigDecimal.ZERO : hours;
        if (amount.signum() == 0 && hours.signum() == 0) return null;
        BenefitRecord b = new BenefitRecord();
        b.setOrganizationId(org);
        b.setType(type);
        b.setAmount(FinancialCalculator.money(amount));
        b.setHoursSaved(hours == null ? BigDecimal.ZERO : hours);
        b.setSourceType(sourceType);
        b.setSourceId(sourceId);
        b.setDescription(description);
        b.setStatus("PENDING_VERIFICATION");
        return records.save(b);
    }

    @Transactional
    public void proposeFromDiscrepancy(Discrepancy d, String outcome) {
        if ("ACCEPTED".equals(outcome)) return; // a concession is not a benefit
        propose(d.getOrganizationId(), "PROFIT_PROTECTED", d.getFinancialImpact().abs(), null, "DISCREPANCY", d.getId(),
                d.getNumber() + " — " + d.getTitle() + " (" + outcome.toLowerCase() + ")");
    }

    @Transactional
    public BenefitRecord decide(UUID id, boolean verify, String reason) {
        if (UserPrincipal.current().role() != Role.FINANCE_MANAGER && UserPrincipal.current().role() != Role.OWNER && UserPrincipal.current().role() != Role.ADMIN) {
            throw ApiException.forbidden("Only a finance manager can verify benefits.");
        }
        BenefitRecord b = records.findById(id).orElseThrow(() -> ApiException.notFound("Benefit record"));
        b.setStatus(verify ? "VERIFIED" : "REJECTED");
        b.setVerifiedBy(UserPrincipal.current().userId());
        b.setVerifiedAt(Instant.now());
        b.setRejectionReason(verify ? null : reason);
        return records.save(b);
    }

    @Transactional
    public BenefitRecord createManual(UUID org, String type, BigDecimal amount, BigDecimal hours, String description) {
        return propose(org, type, amount, hours, "MANUAL", null, description);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> roi(UUID org) {
        // Older benefit records have no currency metadata. Fail closed instead of adding unlike amounts.
        if (needsCurrencyReview(org)) {
            Map<String, Object> unavailable = new LinkedHashMap<>();
            unavailable.put("currencyReview", true);
            unavailable.put("note", "ROI withheld because orders, recoveries or billing use a different currency. Review each currency separately.");
            unavailable.put("hoursSaved", records.verifiedHours(org));
            return unavailable;
        }
        BigDecimal revenue = nz(records.verifiedByType(org, "REVENUE_RECOVERED"));
        BigDecimal profit = nz(records.verifiedByType(org, "PROFIT_PROTECTED"));
        BigDecimal avoided = nz(records.verifiedByType(org, "COST_AVOIDED"));
        BigDecimal hours = nz(records.verifiedHours(org));
        BigDecimal subscriptionSpend = billing.findByOrganizationIdAndStatus(org, "PAID").stream().map(BillingRecord::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal gross = revenue.add(profit).add(avoided);
        BigDecimal net = gross.subtract(subscriptionSpend);
        BigDecimal roi = subscriptionSpend.signum() == 0 ? null : net.multiply(BigDecimal.valueOf(100)).divide(subscriptionSpend, 1, RoundingMode.HALF_UP);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("verifiedRevenueRecovered", revenue); m.put("verifiedProfitProtected", profit); m.put("avoidedExpenditure", avoided);
        m.put("hoursSaved", hours); m.put("subscriptionSpend", subscriptionSpend); m.put("grossBenefit", gross); m.put("netBenefit", net); m.put("roiPct", roi);
        m.put("pendingVerification", records.findByOrganizationIdAndStatus(org, "PENDING_VERIFICATION").size());
        m.put("note", "Only benefits verified by finance or an authorised administrator are included. Detected discrepancies are never counted as savings automatically.");
        return m;
    }

    private static BigDecimal nz(BigDecimal v) { return v == null ? BigDecimal.ZERO : v; }
}
