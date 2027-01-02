package com.revcheck.subscription;

import com.revcheck.common.exception.ApiException;
import com.revcheck.subscription.entity.Plan;
import com.revcheck.subscription.entity.Subscription;
import com.revcheck.subscription.entity.UsageCounter;
import com.revcheck.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/** Plan limits and usage metering (orders per month). Usage is counted per calendar month in UTC. */
@Service
@RequiredArgsConstructor
public class UsageService {
    @org.springframework.beans.factory.annotation.Value("${revcheck.private-demo:false}")
    private boolean privateDemo;

    private final com.revcheck.authentication.MembershipRepository members;
    private final UsageCounterRepository counters;

    @Transactional
    public void checkSeat(UUID org) {
        Subscription s = subscriptions.findLockedByOrganizationId(org).orElseThrow(() -> ApiException.forbidden("No subscription."));
        long count = members.countByOrganizationIdAndStatus(org, "ACTIVE");
        checkCapacity(s.getPlanId(), count + 1);
        if (s.getNextPlanId() != null) checkCapacity(s.getNextPlanId(), count + 1);
    }

    private void checkCapacity(UUID id, long count) {
        Plan plan = plans.findById(id).orElseThrow();
        if (plan.getMaxUsers() > 0 && count > plan.getMaxUsers())
            throw ApiException.limitExceeded(plan.getName() + " allows " + plan.getMaxUsers() + " active users. Check the current and scheduled plans.");
    }
    private final SubscriptionRepository subscriptions;
    private final PlanRepository plans;

    @Transactional
    public int consumeOrder(UUID org) {
        Subscription s = subscriptions.findLockedByOrganizationId(org).orElseThrow(() -> ApiException.forbidden("No subscription found for this organization."));
        if (!java.util.Set.of("TRIALING", "ACTIVE").contains(s.getStatus()) || ("TRIALING".equals(s.getStatus()) && s.getTrialEndsAt() != null && !s.getTrialEndsAt().isAfter(Instant.now()))) {
            if ("TRIALING".equals(s.getStatus())) throw ApiException.limitExceeded("Your trial has ended. Choose a plan to continue.");
            throw ApiException.limitExceeded("Your subscription is " + s.getStatus().toLowerCase() + ". Renew it to continue analysing orders.");
        }
        Plan p = plans.findById(s.getPlanId()).orElseThrow();
        String period = "FREE".equals(p.getCode()) ? "TOTAL" : LocalDate.now(ZoneOffset.UTC).toString().substring(0, 7);
        UsageCounter c = counters.findByOrganizationIdAndPeriodAndMetric(org, period, "ORDERS").orElseGet(() -> {
            UsageCounter n = new UsageCounter();
            n.setOrganizationId(org);
            n.setPeriod(period);
            n.setMetric("ORDERS");
            return n;
        });
        int next = c.getValue() + 1;
        if (p.getMonthlyOrders() > 0 && next > p.getMonthlyOrders()) {
            throw ApiException.limitExceeded("The " + p.getName() + " plan includes " + p.getMonthlyOrders() + " orders" + ("TOTAL".equals(period) ? " in total" : " per month") + ". Upgrade your plan to analyse more orders.");
        }
        c.setValue(next);
        counters.save(c);
        return next;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> usage(UUID org) {
        Subscription s = subscriptions.findByOrganizationId(org).orElse(null);
        Map<String, Object> m = new LinkedHashMap<>();
        if (s == null) return m;
        Plan p = plans.findById(s.getPlanId()).orElse(null);
        String period = p != null && "FREE".equals(p.getCode()) ? "TOTAL" : LocalDate.now(ZoneOffset.UTC).toString().substring(0, 7);
        int used = counters.findByOrganizationIdAndPeriodAndMetric(org, period, "ORDERS").map(UsageCounter::getValue).orElse(0);
        if (s.getTrialEndsAt() != null && ("TRIALING".equals(s.getStatus()) || "EXPIRED".equals(s.getStatus()))) {
            m.put("trialEndsAt", s.getTrialEndsAt());
            m.put("trialDaysLeft", SubscriptionService.remainingDays(Instant.now(), s.getTrialEndsAt()));
        }
        m.put("period", period); m.put("ordersUsed", used); m.put("ordersIncluded", p == null ? 0 : p.getMonthlyOrders());
        m.put("plan", p == null ? null : p.getCode());
        m.put("features", java.util.List.of("CHANGE_MANAGEMENT", "APPROVALS", "RECOVERY", "COPILOT", "WEBHOOKS", "CUSTOM_RULES", "SCHEDULED_REPORTS", "REPORTS_EXPORT")
                .stream().filter(f -> included(s, p, f)).toList());
        m.put("utilizationPct", p == null || p.getMonthlyOrders() == 0 ? null : Math.round(used * 1000.0 / p.getMonthlyOrders()) / 10.0);
        return m;
    }

    /** Feature gates: FREE lacks change management/approvals; COPILOT needs BUSINESS or ENTERPRISE. */
    @Transactional(readOnly = true)
    public boolean hasFeature(UUID org, String feature) {
        Subscription s = subscriptions.findByOrganizationId(org).orElse(null);
        if (s == null) return false;
        Plan p = plans.findById(s.getPlanId()).orElse(null);
        return included(s, p, feature);
    }

    @Transactional(readOnly = true)
    public boolean allowed(String feature) {
        return hasFeature(UserPrincipal.current().organizationId(), feature);
    }

    private boolean included(Subscription subscription, Plan p, String feature) {
        if (privateDemo) return true;
        if (p == null || !"ACTIVE".equals(subscription.getStatus())) return false;
        String code = p.getCode();
        return switch (feature) {
            case "CHANGE_MANAGEMENT", "APPROVALS", "REPORTS_EXPORT" -> !"FREE".equals(code);
            case "RECOVERY", "WEBHOOKS", "CUSTOM_RULES", "ROI" -> !"FREE".equals(code) && !"STARTER".equals(code);
            case "COPILOT", "SCHEDULED_REPORTS" -> "BUSINESS".equals(code) || "ENTERPRISE".equals(code);
            default -> false;
        };
    }
}
