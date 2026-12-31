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
    private final SubscriptionRepository subscriptions;
    private final PlanRepository plans;
    private final BillingRecordRepository billing;
    private final SubscriptionPaymentRepository payments;
    private final DiscountCodeRepository discounts;
    private final SequenceService sequences;
    private final AuditService audit;
    private final NotificationService notifications;
    private final com.revcheck.authentication.OrganizationRepository organizations;

    public static final int TRIAL_DAYS = 30;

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
            s.setCurrentPeriodEnd(Instant.now().plus(TRIAL_DAYS, ChronoUnit.DAYS));
            s.setTrialEndsAt(Instant.now().plus(TRIAL_DAYS, ChronoUnit.DAYS));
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
        m.put("plan", p == null ? null : Map.of("id", p.getId(), "code", p.getCode(), "name", p.getName(), "priceInr", p.getPriceInr(), "priceUsd", p.getPriceUsd(), "monthlyOrders", p.getMonthlyOrders(), "features", p.getFeatures()));
        m.put("plans", plans.findByIsActiveTrueOrderBySortOrderAsc().stream().map(x -> Map.of("id", x.getId(), "code", x.getCode(), "name", x.getName(), "priceInr", x.getPriceInr(), "priceUsd", x.getPriceUsd(), "monthlyOrders", x.getMonthlyOrders(), "features", x.getFeatures())).toList());
        m.put("billingHistory", billing.findByOrganizationIdOrderByCreatedAtDesc(org));
        m.put("currency", organizations.findById(org).map(o -> o.getCurrency()).orElse("INR"));
        return m;
    }

    @Transactional
    public Subscription changePlan(UUID org, String planCode, String billingCycle, String discountCode) {
        Subscription s = subscriptions.findByOrganizationId(org).orElseThrow(() -> ApiException.notFound("Subscription"));
        Plan target = plans.findByCode(planCode.toUpperCase()).orElseThrow(() -> ApiException.badRequest("Unknown plan " + planCode));
        if ("ENTERPRISE".equals(target.getCode())) throw ApiException.badRequest("Enterprise plans are provisioned by the RevCheck team. Please contact sales.");
        boolean wasPaid = !"FREE".equals(plans.findById(s.getPlanId()).map(Plan::getCode).orElse("FREE"));
        String cycle = billingCycle == null ? s.getBillingCycle() : billingCycle.toUpperCase();
        if (!List.of("MONTHLY", "ANNUAL").contains(cycle)) throw ApiException.badRequest("Billing cycle must be MONTHLY or ANNUAL.");
        s.setBillingCycle(cycle);
        if (discountCode != null && !discountCode.isBlank()) {
            DiscountCode d = discounts.findByCodeIgnoreCase(discountCode.trim()).orElseThrow(() -> ApiException.badRequest("Discount code is not valid."));
            if (!d.isActive() || (d.getValidTo() != null && d.getValidTo().isBefore(LocalDate.now())) || (d.getMaxUses() != null && d.getUsedCount() >= d.getMaxUses())) throw ApiException.badRequest("Discount code has expired.");
            s.setDiscountCode(d.getCode());
            d.setUsedCount(d.getUsedCount() + 1);
        }
        s.setPlanId(target.getId());
        s.setStatus("ACTIVE");
        s.setCancelAtPeriodEnd(false);
        if ("FREE".equals(target.getCode())) {
            s.setCurrentPeriodEnd(Instant.now().plus(TRIAL_DAYS, ChronoUnit.DAYS));
        } else {
            s.setCurrentPeriodStart(Instant.now());
            s.setCurrentPeriodEnd(Instant.now().plus("ANNUAL".equals(cycle) ? 365 : 30, ChronoUnit.DAYS));
            if (!wasPaid) issueBillingRecord(s, "SUBSCRIPTION", "Subscription: " + target.getName() + " (" + cycle.toLowerCase() + ")", price(s, target));
        }
        subscriptions.save(s);
        audit.log("SUBSCRIPTION_CHANGED", "Subscription", s.getId(), target.getName(), null, null);
        notifications.pushRoles(org, NotificationService.roles(Role.OWNER, Role.ADMIN), "SUBSCRIPTION_CHANGED", "Subscription updated", "Your organization is now on the " + target.getName() + " plan.", "/settings/subscription");
        return s;
    }

    private BigDecimal price(Subscription s, Plan p) {
        String currency = organizations.findById(s.getOrganizationId()).map(o -> o.getCurrency()).orElse("INR");
        BigDecimal base = "USD".equals(currency) ? p.getPriceUsd() : p.getPriceInr();
        if ("ANNUAL".equals(s.getBillingCycle())) base = base.multiply(new BigDecimal("12")).multiply(new BigDecimal("0.85"));
        if (s.getDiscountCode() != null) {
            BigDecimal pct = discounts.findByCodeIgnoreCase(s.getDiscountCode()).map(DiscountCode::getPct).orElse(BigDecimal.ZERO);
            base = base.multiply(BigDecimal.ONE.subtract(pct.divide(FinancialCalculator.HUNDRED, java.math.MathContext.DECIMAL128)));
        }
        return FinancialCalculator.money(base.setScale(2, RoundingMode.HALF_UP));
    }

    @Transactional
    public Subscription cancel(UUID org, boolean atPeriodEnd) {
        Subscription s = subscriptions.findByOrganizationId(org).orElseThrow(() -> ApiException.notFound("Subscription"));
        if (!UserPrincipal.current().has("subscription:write")) throw ApiException.forbidden("Only owners or admins can change the subscription.");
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
        for (Subscription s : subscriptions.findByStatus("ACTIVE")) {
            Plan p = plans.findById(s.getPlanId()).orElse(null);
            if (p == null || "FREE".equals(p.getCode())) continue;
            if (s.getCurrentPeriodEnd().isBefore(now)) {
                if (s.isCancelAtPeriodEnd()) { s.setStatus("CANCELLED"); s.setCancelledAt(now); subscriptions.save(s); continue; }
                String periodKey = now.toString().substring(0, 7);
                boolean already = billing.findByOrganizationIdOrderByCreatedAtDesc(s.getOrganizationId()).stream().anyMatch(b -> b.getPeriodStart() != null && b.getPeriodStart().toString().startsWith(periodKey));
                s.setCurrentPeriodStart(s.getCurrentPeriodEnd());
                s.setCurrentPeriodEnd(s.getCurrentPeriodEnd().plus("ANNUAL".equals(s.getBillingCycle()) ? 365 : 30, ChronoUnit.DAYS));
                subscriptions.save(s);
                if (!already) issueBillingRecord(s, "SUBSCRIPTION", "Subscription: " + p.getName(), price(s, p));
            }
        }
        for (Subscription s : subscriptions.findByStatus("TRIALING")) {
            Plan p = plans.findById(s.getPlanId()).orElse(null);
            if (p != null && "FREE".equals(p.getCode()) && s.getTrialEndsAt() != null && s.getTrialEndsAt().isBefore(now)) {
                s.setStatus("EXPIRED");
                subscriptions.save(s);
                notifications.pushRoles(s.getOrganizationId(), NotificationService.roles(Role.OWNER, Role.ADMIN), "TRIAL_EXPIRED", "Evaluation period ended", "Choose a plan to keep analysing orders.", "/settings/subscription");
            }
        }
    }

    private BillingRecord issueBillingRecord(Subscription s, String type, String description, BigDecimal amount) {
        String currency = organizations.findById(s.getOrganizationId()).map(o -> o.getCurrency()).orElse("INR");
        BillingRecord b = new BillingRecord();
        b.setOrganizationId(s.getOrganizationId());
        b.setSubscriptionId(s.getId());
        b.setType(type);
        b.setInvoiceNumber(sequences.next(s.getOrganizationId(), "BILL"));
        b.setDescription(description);
        b.setAmount(amount);
        b.setCurrency(currency);
        b.setStatus("PENDING");
        b.setPeriodStart(LocalDate.now());
        b.setPeriodEnd(LocalDate.now().plus("ANNUAL".equals(s.getBillingCycle()) ? 365 : 30, ChronoUnit.DAYS));
        b.setDueDate(LocalDate.now().plus(15, java.time.temporal.ChronoUnit.DAYS));
        return billing.save(b);
    }

    /** Marks a billing record as paid. Idempotent on the provider idempotency key. */
    @Transactional
    public BillingRecord recordPayment(UUID billingRecordId, String provider, String externalId, BigDecimal amount, String currency, String idempotencyKey, boolean signatureVerified) {
        if (payments.findByIdempotencyKey(idempotencyKey).isPresent()) return billing.findById(billingRecordId).orElse(null);
        BillingRecord b = billing.findById(billingRecordId).orElseThrow(() -> ApiException.notFound("Billing record"));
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
        if (!signatureVerified) return b; // stored for audit, not applied
        b.setStatus("PAID");
        b.setPaidAt(Instant.now());
        billing.save(b);
        Subscription s = subscriptions.findByOrganizationId(b.getOrganizationId()).orElse(null);
        if (s != null && "PAST_DUE".equals(s.getStatus())) { s.setStatus("ACTIVE"); subscriptions.save(s); }
        return b;
    }

    /** Development payment provider: marks a billing record paid without an external gateway (clearly labelled provider=DEV). */
    @Transactional
    public BillingRecord devPay(UUID billingRecordId) {
        BillingRecord b = billing.findById(billingRecordId).orElseThrow(() -> ApiException.notFound("Billing record"));
        if (!"PENDING".equals(b.getStatus())) throw ApiException.conflict("ALREADY_PAID", "This invoice is already " + b.getStatus().toLowerCase() + ".");
        return recordPayment(b.getId(), "DEV", "dev-" + UUID.randomUUID(), b.getAmount(), b.getCurrency(), "dev-" + b.getId(), true);
    }
}
