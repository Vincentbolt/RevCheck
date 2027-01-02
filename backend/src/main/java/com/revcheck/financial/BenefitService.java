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
        UUID org = UserPrincipal.current().organizationId();
        BenefitRecord b = records.findByOrganizationIdAndId(org, id).orElseThrow(() -> ApiException.notFound("Benefit record"));
        if (!"PENDING_VERIFICATION".equals(b.getStatus()))
            throw ApiException.conflict("ALREADY_REVIEWED", "This benefit has already been reviewed.");
        if (verify) {
            String ref = reason == null ? "" : reason.strip().toUpperCase(java.util.Locale.ROOT);
            if (ref.length() < 3 || ref.length() > 120 || "VERIFIED BY FINANCE".equals(ref))
                throw ApiException.badRequest("Enter a unique evidence reference of 3–120 characters.");
            if (records.existsByOrganizationIdAndEvidenceRefAndStatus(org, ref, "VERIFIED"))
                throw ApiException.conflict("DUPLICATE_BENEFIT", "This financial event has already been verified.");
            b.setEvidenceRef(ref);
        }
        b.setStatus(verify ? "VERIFIED" : "REJECTED");
        b.setVerifiedBy(UserPrincipal.current().userId());
        b.setVerifiedAt(Instant.now());
        b.setRejectionReason(verify ? null : reason);
        try {
            return records.saveAndFlush(b);
        } catch (org.springframework.dao.DataIntegrityViolationException duplicate) {
            throw ApiException.conflict("BENEFIT_CONFLICT", "Check the evidence reference and refresh the ledger.");
        }
    }

    @Transactional
    public BenefitRecord createManual(UUID org, String type, BigDecimal amount, BigDecimal hours, String description) {
        if ("EXPENDITURE_AVOIDED".equals(type)) type = "COST_AVOIDED";
        if (!java.util.Set.of("REVENUE_RECOVERED","PROFIT_PROTECTED","COST_AVOIDED","HOURS_SAVED").contains(type)
                || description == null || description.isBlank() || nz(amount).signum() < 0 || nz(hours).signum() < 0
                || nz(amount).stripTrailingZeros().scale() > 2 || nz(hours).stripTrailingZeros().scale() > 2
                || nz(hours).compareTo(new BigDecimal("1000000")) >= 0 || nz(amount).compareTo(BigDecimal.TEN.pow(16)) >= 0
                || ("HOURS_SAVED".equals(type) ? nz(hours).signum() == 0 || nz(amount).signum() != 0 : nz(amount).signum() == 0))
            throw ApiException.badRequest("Enter a supported benefit, evidence and a positive amount or hours saved, with at most two decimals.");
        return propose(org, type, amount, hours, "MANUAL", null, description.trim());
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
        BigDecimal avoided = nz(records.verifiedByType(org, "COST_AVOIDED"))
                .add(nz(records.verifiedByType(org, "EXPENDITURE_AVOIDED")));
        BigDecimal hours = nz(records.verifiedHours(org));
        BigDecimal subscriptionSpend = billing.findByOrganizationIdAndStatus(org, "PAID").stream().map(BillingRecord::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal gross = profit.add(avoided);
        BigDecimal net = gross.subtract(subscriptionSpend);
        BigDecimal roi = subscriptionSpend.signum() == 0 ? null : net.multiply(BigDecimal.valueOf(100)).divide(subscriptionSpend, 1, RoundingMode.HALF_UP);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("verifiedRevenueRecovered", revenue); m.put("verifiedProfitProtected", profit); m.put("avoidedExpenditure", avoided);
        m.put("hoursSaved", hours); m.put("subscriptionSpend", subscriptionSpend); m.put("grossBenefit", gross); m.put("netBenefit", net); m.put("roiPct", roi);
        m.put("pendingVerification", records.findByOrganizationIdAndStatus(org, "PENDING_VERIFICATION").size());
        m.put("note", "Verified protected profit plus costs avoided, less paid subscription fees. Recovered sales and hours are shown separately.");
        return m;
    }

    private static BigDecimal nz(BigDecimal v) { return v == null ? BigDecimal.ZERO : v; }
}
