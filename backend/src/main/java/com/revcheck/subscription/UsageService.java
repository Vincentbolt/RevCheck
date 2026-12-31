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
    private final UsageCounterRepository counters;
    private final SubscriptionRepository subscriptions;
    private final PlanRepository plans;

    @Transactional
    public int consumeOrder(UUID org) {
        Subscription s = subscriptions.findByOrganizationId(org).orElseThrow(() -> ApiException.forbidden("No subscription found for this organization."));
        if ("EXPIRED".equals(s.getStatus()) || "CANCELLED".equals(s.getStatus())) {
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
        m.put("period", period); m.put("ordersUsed", used); m.put("ordersIncluded", p == null ? 0 : p.getMonthlyOrders());
        m.put("plan", p == null ? null : p.getCode());
        m.put("utilizationPct", p == null || p.getMonthlyOrders() == 0 ? null : Math.round(used * 1000.0 / p.getMonthlyOrders()) / 10.0);
        return m;
    }

    /** Feature gates: FREE lacks change management/approvals; COPILOT needs BUSINESS or ENTERPRISE. */
    @Transactional(readOnly = true)
    public boolean hasFeature(UUID org, String feature) {
        Subscription s = subscriptions.findByOrganizationId(org).orElse(null);
        if (s == null) return false;
        Plan p = plans.findById(s.getPlanId()).orElse(null);
        if (p == null) return false;
        String code = p.getCode();
        return switch (feature) {
            case "CHANGE_MANAGEMENT", "APPROVALS", "REPORTS_EXPORT" -> !"FREE".equals(code);
            case "RECOVERY", "WEBHOOKS", "CUSTOM_RULES", "ROI" -> !"FREE".equals(code) && !"STARTER".equals(code);
            case "COPILOT", "SCHEDULED_REPORTS" -> "BUSINESS".equals(code) || "ENTERPRISE".equals(code);
            default -> true;
        };
    }
}
