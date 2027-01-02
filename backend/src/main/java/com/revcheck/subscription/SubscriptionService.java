package com.revcheck.subscription;

import com.revcheck.common.exception.ApiException;
import com.revcheck.common.service.SequenceService;
import com.revcheck.financial.FinancialCalculator;
import com.revcheck.organization.AuditService;
import com.revcheck.organization.NotificationService;
import com.revcheck.security.Role;
import com.revcheck.security.UserPrincipal;
import com.revcheck.subscription.entity.*;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class SubscriptionService {
    private final com.revcheck.authentication.MembershipRepository members;
    private final SubscriptionRepository subscriptions;
    private final PlanRepository plans;
    private final BillingRecordRepository billing;
    private final SubscriptionPaymentRepository payments;
    private final DiscountCodeRepository discounts;
    private final SequenceService sequences;
    private final AuditService audit;
    private final NotificationService notifications;
    private final com.revcheck.authentication.OrganizationRepository organizations;

    public static final int TRIAL_DAYS = 15;

    /** Every new organization starts on the free evaluation plan (trial = evaluation window). */
    @Transactional
    public Subscription ensureTrial(com.revcheck.authentication.entity.Organization org) {
        return subscriptions.findByOrganizationId(org.getId()).orElseGet(() -> {
            Subscription s = new Subscription();
            s.setOrganizationId(org.getId());
            s.setPlanId(plans.findByCode("FREE").orElseThrow().getId());
            s.setStatus("TRIALING");
            s.setBillingCycle("MONTHLY");
            s.setCurrentPeriodStart(Instant.now());
            s.setCurrentPeriodEnd(s.getCurrentPeriodStart().plus(TRIAL_DAYS, ChronoUnit.DAYS));
            s.setTrialEndsAt(s.getCurrentPeriodEnd());
            return subscriptions.save(s);
        });
    }

    @Transactional(readOnly = true)
    public Map<String, Object> view(UUID org) {
        Subscription s = subscriptions.findByOrganizationId(org).orElse(null);
        if (s == null) return Map.of();
        Plan p = plans.findById(s.getPlanId()).orElse(null);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", s.getId()); m.put("status", s.getStatus()); m.put("billingCycle", s.getBillingCycle());
        m.put("currentPeriodStart", s.getCurrentPeriodStart()); m.put("currentPeriodEnd", s.getCurrentPeriodEnd()); m.put("trialEndsAt", s.getTrialEndsAt());
        m.put("cancelAtPeriodEnd", s.isCancelAtPeriodEnd()); m.put("discountCode", s.getDiscountCode());
        m.put("activeUsers", members.countByOrganizationIdAndStatus(org, "ACTIVE"));
        m.put("nextPlanId", s.getNextPlanId());
        m.put("nextCycle", s.getNextCycle());
        m.put("plan", p == null ? null : Map.of("id", p.getId(), "code", p.getCode(), "name", p.getName(), "priceInr", p.getPriceInr(), "priceUsd", p.getPriceUsd(), "monthlyOrders", p.getMonthlyOrders(), "maxUsers", p.getMaxUsers(), "features", p.getFeatures()));
        m.put("plans", plans.findByIsActiveTrueOrderBySortOrderAsc().stream().map(x -> Map.of("id", x.getId(), "code", x.getCode(), "name", x.getName(), "priceInr", x.getPriceInr(), "priceUsd", x.getPriceUsd(), "monthlyOrders", x.getMonthlyOrders(), "maxUsers", x.getMaxUsers(), "features", x.getFeatures())).toList());
        m.put("billingHistory", billing.findByOrganizationIdOrderByCreatedAtDesc(org));
        m.put("currency", billingCurrency(org));
        return m;
    }

    @Transactional
    public Subscription changePlan(UUID org, String planCode, String billingCycle, String discountCode) {
        Subscription s = subscriptions.findLockedByOrganizationId(org).orElseThrow(() -> ApiException.notFound("Subscription"));
        Plan target = plans.findByCode(planCode.toUpperCase()).orElseThrow(() -> ApiException.badRequest("Unknown plan " + planCode));
        if ("ENTERPRISE".equals(target.getCode())) throw ApiException.badRequest("Enterprise plans are provisioned by the RevCheck team. Please contact sales.");
        Plan current = plans.findById(s.getPlanId()).orElseThrow();
        if (!target.isActive() || "ENTERPRISE".equals(current.getCode()))
            throw ApiException.badRequest("Contact sales for this plan change.");
        String cycle = billingCycle == null ? s.getBillingCycle() : billingCycle.toUpperCase(java.util.Locale.ROOT);
        if (!List.of("MONTHLY", "ANNUAL").contains(cycle)) throw ApiException.badRequest("Invalid billing cycle.");
        boolean paid = !"FREE".equals(current.getCode()) && "ACTIVE".equals(s.getStatus());
        boolean resume = paid && current.getId().equals(target.getId()) && cycle.equals(s.getBillingCycle());
        if (!resume && target.getMaxUsers() > 0 && members.countByOrganizationIdAndStatus(org, "ACTIVE") > target.getMaxUsers())
            throw ApiException.limitExceeded("Reduce active users to " + target.getMaxUsers() + " before changing plan.");
        if ("FREE".equals(target.getCode())) {
            if (!paid) throw ApiException.badRequest("The evaluation cannot be restarted.");
            return cancel(org, true);
        }
        if ("PAST_DUE".equals(s.getStatus())) throw ApiException.badRequest("Settle outstanding invoices before changing plans.");
        if (paid && discountCode != null && !discountCode.isBlank()) throw ApiException.badRequest("Discounts apply at initial checkout.");
        s.setCancelAtPeriodEnd(false);
        s.setNextPlanId(null);
        s.setNextCycle(null);
        if (paid) {
            if (!resume) {
                s.setNextPlanId(target.getId());
                s.setNextCycle(cycle);
            }
            audit.log("SUBSCRIPTION_SCHEDULE", "Subscription", s.getId(), target.getName(), null, null);
            return subscriptions.save(s);
        }
        s.setBillingCycle(cycle);
        s.setDiscountCode(null);
        if (discountCode != null && !discountCode.isBlank()) {
            DiscountCode d = discounts.findLockedByCodeIgnoreCase(discountCode.trim()).orElseThrow(() -> ApiException.badRequest("Discount code is not valid."));
            LocalDate today = LocalDate.now(java.time.ZoneOffset.UTC);
            if (!d.isActive() || (d.getValidFrom() != null && d.getValidFrom().isAfter(today))
                || (d.getValidTo() != null && d.getValidTo().isBefore(today))
                || (d.getMaxUses() != null && d.getUsedCount() >= d.getMaxUses())
                || d.getPct().signum() < 0 || d.getPct().compareTo(FinancialCalculator.HUNDRED) > 0)
                throw ApiException.badRequest("Discount code is unavailable.");
            s.setDiscountCode(d.getCode());
            d.setUsedCount(d.getUsedCount() + 1);
        }
        s.setPlanId(target.getId());
        s.setStatus("ACTIVE");
        s.setCancelledAt(null);
        s.setCurrentPeriodStart(Instant.now());
        s.setCurrentPeriodEnd(endOfPeriod(s.getCurrentPeriodStart(), cycle));
        issueBillingRecord(s, "SUBSCRIPTION", "Subscription: " + target.getName() + " (" + cycle.toLowerCase() + ")", price(s, target));
        subscriptions.save(s);
        audit.log("SUBSCRIPTION_CHANGED", "Subscription", s.getId(), target.getName(), null, null);
        notifications.pushRoles(org, NotificationService.roles(Role.OWNER, Role.ADMIN), "SUBSCRIPTION_CHANGED", "Subscription updated", "Your organization is now on the " + target.getName() + " plan.", "/settings/subscription");
        return s;
    }

    private String billingCurrency(UUID org) {
        return organizations.findById(org).map(o -> "USD".equals(o.getCurrency()) ? "USD" : "INR").orElse("INR");
    }

    static Instant endOfPeriod(Instant start, String cycle) {
        return start.atZone(java.time.ZoneOffset.UTC).plusMonths("ANNUAL".equals(cycle) ? 12 : 1).toInstant();
    }

    static BigDecimal cyclePrice(BigDecimal monthly, String cycle) {
        return monthly.multiply("ANNUAL".equals(cycle) ? new BigDecimal("10.20") : BigDecimal.ONE)
                .setScale(2, RoundingMode.HALF_UP);
    }

    private BigDecimal price(Subscription s, Plan p) {
        String currency = billingCurrency(s.getOrganizationId());
        BigDecimal base = "USD".equals(currency) ? p.getPriceUsd() : p.getPriceInr();
        base = cyclePrice(base, s.getBillingCycle());
        if (s.getDiscountCode() != null) {
            BigDecimal pct = discounts.findByCodeIgnoreCase(s.getDiscountCode()).map(DiscountCode::getPct).orElse(BigDecimal.ZERO);
            base = base.multiply(BigDecimal.ONE.subtract(pct.divide(FinancialCalculator.HUNDRED, java.math.MathContext.DECIMAL128)));
        }
        return FinancialCalculator.money(base.setScale(2, RoundingMode.HALF_UP));
    }

    @Transactional
    public Subscription cancel(UUID org, boolean atPeriodEnd) {
        Subscription s = subscriptions.findLockedByOrganizationId(org).orElseThrow(() -> ApiException.notFound("Subscription"));
        if (!UserPrincipal.current().has("subscription:write")) throw ApiException.forbidden("Only owners or admins can change the subscription.");
        s.setNextPlanId(null);
        s.setNextCycle(null);
        if (atPeriodEnd) {
            s.setCancelAtPeriodEnd(true);
        } else {
            s.setStatus("CANCELLED");
            s.setCancelledAt(Instant.now());
            s.setPlanId(plans.findByCode("FREE").orElseThrow().getId());
        }
        subscriptions.save(s);
        audit.log("SUBSCRIPTION_CANCELLED", "Subscription", s.getId(), null, null, null);
        return s;
    }

    /** Monthly billing generation for active paid subscriptions (idempotent per period). */
    @Scheduled(cron = "0 0 3 * * *")
    @Transactional
    public void generateBilling() {
        Instant now = Instant.now();
        // Invoice terms allow a 15-day payment window. Do not renew delinquent accounts.
        for (UUID org : billing.overdueOrganizations(LocalDate.now(java.time.ZoneOffset.UTC))) {
            subscriptions.findLockedByOrganizationId(org).filter(sub -> "ACTIVE".equals(sub.getStatus()))
                    .filter(sub -> billing.hasOverdue(org, LocalDate.now(java.time.ZoneOffset.UTC)))
                    .ifPresent(sub -> sub.setStatus("PAST_DUE"));
        }
        for (Subscription s : subscriptions.findByStatusAndCurrentPeriodEndBefore("ACTIVE", now)) {
            if (s.isCancelAtPeriodEnd()) {
                s.setStatus("CANCELLED");
                s.setCancelledAt(now);
                continue;
            }
            if (s.getNextPlanId() != null) {
                s.setPlanId(s.getNextPlanId());
                s.setBillingCycle(s.getNextCycle());
                s.setNextPlanId(null);
                s.setNextCycle(null);
            }
            Plan p = plans.findById(s.getPlanId()).orElseThrow();
            if ("FREE".equals(p.getCode()) || "ENTERPRISE".equals(p.getCode())) continue;
            s.setCurrentPeriodStart(s.getCurrentPeriodEnd());
            s.setCurrentPeriodEnd(endOfPeriod(s.getCurrentPeriodStart(), s.getBillingCycle()));
            issueBillingRecord(s, "SUBSCRIPTION", "Subscription: " + p.getName(), price(s, p));
        }
        for (Subscription s : subscriptions.findByStatus("TRIALING")) {
            Plan p = plans.findById(s.getPlanId()).orElse(null);
            if (p == null || !"FREE".equals(p.getCode()) || s.getTrialEndsAt() == null) continue;
            int days = remainingDays(now, s.getTrialEndsAt());
            if (days > 0 && days <= 3) {
                int milestone = days == 1 ? 1 : 3;
                if (s.getReminderDays() == null || s.getReminderDays() > milestone) {
                    notifications.pushRoles(s.getOrganizationId(), NotificationService.roles(Role.OWNER, Role.ADMIN),
                            "TRIAL_REMINDER", "Trial ending soon", "Your trial ends on " + s.getTrialEndsAt().atZone(java.time.ZoneOffset.UTC).toLocalDate()
                            + " UTC. Choose a plan to continue checking orders.", "/settings/subscription");
                    s.setReminderDays(milestone);
                }
            }
            if (days == 0) {
                s.setStatus("EXPIRED");
                subscriptions.save(s);
                notifications.pushRoles(s.getOrganizationId(), NotificationService.roles(Role.OWNER, Role.ADMIN), "TRIAL_EXPIRED", "Evaluation period ended", "Choose a plan to keep analysing orders.", "/settings/subscription");
            }
        }
    }

    static int remainingDays(Instant now, Instant end) {
        return end.isAfter(now) ? Math.toIntExact(ChronoUnit.DAYS.between(now, end.minusNanos(1)) + 1) : 0;
    }

    private BillingRecord issueBillingRecord(Subscription s, String type, String description, BigDecimal amount) {
        String currency = billingCurrency(s.getOrganizationId());
        BillingRecord b = new BillingRecord();
        b.setOrganizationId(s.getOrganizationId());
        b.setSubscriptionId(s.getId());
        b.setType(type);
        b.setInvoiceNumber(sequences.next(s.getOrganizationId(), "BILL"));
        b.setDescription(description);
        b.setAmount(amount);
        b.setCurrency(currency);
        b.setStatus("PENDING");
        b.setPeriodStart(s.getCurrentPeriodStart().atZone(java.time.ZoneOffset.UTC).toLocalDate());
        b.setPeriodEnd(s.getCurrentPeriodEnd().atZone(java.time.ZoneOffset.UTC).toLocalDate());
        b.setDueDate(LocalDate.now(java.time.ZoneOffset.UTC).plusDays(15));
        if (amount.signum() == 0) {
            b.setStatus("PAID");
            b.setPaidAt(Instant.now());
        }
        return billing.save(b);
    }

    static void validateAmount(BillingRecord b, BigDecimal amount, String currency) {
        if (amount == null || amount.signum() <= 0 || b.getAmount().compareTo(amount) != 0 || !b.getCurrency().equalsIgnoreCase(currency))
            throw ApiException.badRequest("Payment must match the invoice amount and currency.");
    }

    /** Marks a billing record as paid. Idempotent on the provider idempotency key. */
    @Transactional
    public BillingRecord recordPayment(UUID billingRecordId, String provider, String externalId, BigDecimal amount, String currency, String idempotencyKey, boolean signatureVerified) {
        if (!signatureVerified || externalId == null || externalId.isBlank()) throw ApiException.badRequest("Unverified payment.");
        BillingRecord b = billing.findLockedById(billingRecordId).orElseThrow(() -> ApiException.notFound("Billing record"));
        validateAmount(b, amount, currency);
        var previous = payments.findByIdempotencyKey(idempotencyKey);
        if (previous.isPresent() && !billingRecordId.equals(previous.get().getBillingRecordId()))
            throw ApiException.badRequest("Payment reference already used.");
        if ("PAID".equals(b.getStatus())) return b;
        if (!"PENDING".equals(b.getStatus()) || previous.isPresent()) throw ApiException.badRequest("Payment cannot be applied.");
        SubscriptionPayment p = new SubscriptionPayment();
        p.setBillingRecordId(b.getId());
        p.setOrganizationId(b.getOrganizationId());
        p.setProvider(provider);
        p.setExternalId(externalId);
        p.setAmount(amount);
        p.setCurrency(currency);
        p.setStatus("CAPTURED");
        p.setSignatureVerified(signatureVerified);
        p.setIdempotencyKey(idempotencyKey);
        payments.save(p);
        b.setStatus("PAID");
        b.setPaidAt(Instant.now());
        billing.save(b);
        Subscription s = subscriptions.findLockedByOrganizationId(b.getOrganizationId()).orElse(null);
        if (s != null && "PAST_DUE".equals(s.getStatus()) && !billing.hasOverdue(b.getOrganizationId(), LocalDate.now(java.time.ZoneOffset.UTC))) { s.setStatus("ACTIVE"); subscriptions.save(s); }
        return b;
    }

    /** Development payment provider: marks a billing record paid without an external gateway (clearly labelled provider=DEV). */
    @Transactional
    public BillingRecord devPay(UUID billingRecordId) {
        BillingRecord b = billing.findById(billingRecordId).orElseThrow(() -> ApiException.notFound("Billing record"));
        if (!b.getOrganizationId().equals(UserPrincipal.current().organizationId())) throw ApiException.notFound("Billing record");
        if (!"PENDING".equals(b.getStatus())) throw ApiException.conflict("ALREADY_PAID", "This invoice is already " + b.getStatus().toLowerCase() + ".");
        return recordPayment(b.getId(), "DEV", "dev-" + UUID.randomUUID(), b.getAmount(), b.getCurrency(), "dev-" + b.getId(), true);
    }
}
