package com.revcheck.administration;

import com.revcheck.authentication.*;
import com.revcheck.subscription.*;
import com.revcheck.subscription.entity.*;
import com.revcheck.authentication.entity.*;
import com.revcheck.common.api.ApiResponse;
import com.revcheck.common.exception.ApiException;
import com.revcheck.organization.AuditService;
import com.revcheck.security.UserPrincipal;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Platform operations across tenants (native SQL so the tenant filter does not apply). */
@RestController
@RequestMapping("/api/v1/platform")
@PreAuthorize("hasRole('PLATFORM_ADMIN')")
@RequiredArgsConstructor
public class PlatformAdminController {
    private final JdbcTemplate jdbc;
    private final OrganizationRepository organizations;
    private final SubscriptionRepository subscriptions;
    private final PlanRepository plans;
    private final BillingRecordRepository billing;
    private final SubscriptionPaymentRepository payments;
    private final UserRepository users;
    private final SupportTicketRepository tickets;
    private final JobRunRepository jobs;
    private final AuditService audit;
    private final ObjectMapper json;

    public record PlatformSettings(@NotBlank String key, Object value) {}

    @GetMapping("/dashboard")
    public ApiResponse<Map<String, Object>> dashboard() {
        Map<String, Object> m = new java.util.LinkedHashMap<>();
        m.put("organizations", count("select count(*) from organizations"));
        m.put("activeSubscriptions", count("select count(*) from subscriptions where status = 'ACTIVE'"));
        m.put("trialing", count("select count(*) from subscriptions where status = 'TRIALING'"));
        m.put("users", count("select count(*) from users"));
        m.put("ordersProcessed", count("select count(*) from purchase_orders"));
        m.put("documentsProcessed", count("select count(*) from documents where status = 'PROCESSED'"));
        m.put("mrrInr", dec("select coalesce(sum(case when currency = 'INR' then amount else 0 end),0) from billing_records where status = 'PAID'"));
        m.put("mrrUsd", dec("select coalesce(sum(case when currency = 'USD' then amount else 0 end),0) from billing_records where status = 'PAID'"));
        m.put("aiSpendUsd", dec("select coalesce(sum(cost_usd),0) from ai_usage_records"));
        m.put("aiTokens", count("select coalesce(sum(tokens_in + tokens_out),0) from ai_usage_records"));
        m.put("byPlan", jdbc.queryForList("select p.code as plan, count(*) as organizations from subscriptions s join plans p on p.id = s.plan_id group by p.code order by 2 desc"));
        m.put("signupsByMonth", jdbc.queryForList("select to_char(date_trunc('month', created_at), 'YYYY-MM') as month, count(*) as organizations from organizations group by 1 order by 1"));
        m.put("topOrganizations", jdbc.queryForList("select o.name, o.slug, (select count(*) from purchase_orders po where po.organization_id = o.id) as orders, (select count(*) from users u join organization_memberships m on m.user_id = u.id where m.organization_id = o.id) as users from organizations o order by orders desc limit 8"));
        return ApiResponse.ok(m);
    }

    @GetMapping("/organizations")
    public ApiResponse<List<Map<String, Object>>> organizationsList(@RequestParam(required = false) String q) {
        String sql = "select o.id, o.name, o.slug, o.industry, o.country, o.currency, o.is_demo, o.created_at, o.onboarding_completed_at is not null as onboarded, " +
                "(select p.code from subscriptions s join plans p on p.id = s.plan_id where s.organization_id = o.id) as plan, " +
                "(select s.status from subscriptions s where s.organization_id = o.id) as subscription_status, " +
                "(select count(*) from purchase_orders po where po.organization_id = o.id) as orders, " +
                "(select count(*) from organization_memberships m where m.organization_id = o.id) as members from organizations o" +
                (q == null || q.isBlank() ? "" : " where lower(o.name) like lower(?) or lower(o.slug) like lower(?)") + " order by o.created_at desc";
        List<Map<String, Object>> rows = q == null || q.isBlank() ? jdbc.queryForList(sql) : jdbc.queryForList(sql, "%" + q + "%", "%" + q + "%");
        return ApiResponse.list(rows);
    }

    @GetMapping("/organizations/{id}")
    public ApiResponse<Map<String, Object>> organization(@PathVariable UUID id) {
        List<Map<String, Object>> rows = jdbc.queryForList("select o.*, (select count(*) from purchase_orders po where po.organization_id = o.id) as orders from organizations o where o.id = ?", id);
        if (rows.isEmpty()) throw ApiException.notFound("Organization");
        Map<String, Object> m = new java.util.LinkedHashMap<>(rows.get(0));
        m.put("members", jdbc.queryForList("select u.name, u.email, m.role, m.status from organization_memberships m join users u on u.id = m.user_id where m.organization_id = ?", id));
        m.put("subscription", subscriptions.findByOrganizationId(id).map(s -> Map.of("status", s.getStatus(), "planId", s.getPlanId(), "billingCycle", s.getBillingCycle())).orElse(null));
        return ApiResponse.ok(m);
    }

    @PostMapping("/organizations/{id}/plan")
    @Transactional
    public ApiResponse<Void> setPlan(@PathVariable UUID id, @RequestBody Map<String, String> body) {
        Plan p = plans.findByCode(body.getOrDefault("plan", "FREE").toUpperCase()).orElseThrow(() -> ApiException.badRequest("Unknown plan"));
        Subscription s = subscriptions.findLockedByOrganizationId(id).orElseThrow(() -> ApiException.notFound("Subscription"));
        s.setNextPlanId(null);
        s.setNextCycle(null);
        s.setPlanId(p.getId());
        if (body.containsKey("status")) s.setStatus(body.get("status").toUpperCase());
        subscriptions.save(s);
        audit.log("PLATFORM_PLAN_CHANGED", "Organization", id, p.getCode(), null, null);
        return ApiResponse.ok(null);
    }

    @DeleteMapping("/organizations/{id}")
    @Transactional
    public ApiResponse<Void> deleteOrganization(@PathVariable UUID id) {
        Organization o = organizations.findById(id).orElseThrow(() -> ApiException.notFound("Organization"));
        if (!o.isDemo()) throw ApiException.badRequest("Only demo organizations can be deleted from the platform console. Real customer data requires the documented off-boarding process.");
        jdbc.update("delete from purchase_orders where organization_id = ?", id);
        jdbc.update("delete from customers where organization_id = ?", id);
        jdbc.update("delete from products where organization_id = ?", id);
        jdbc.update("delete from quotations where organization_id = ?", id);
        jdbc.update("delete from documents where organization_id = ?", id);
        jdbc.update("delete from subscriptions where organization_id = ?", id);
        jdbc.update("delete from organization_memberships where organization_id = ?", id);
        jdbc.update("delete from departments where organization_id = ?", id);
        organizations.delete(o);
        audit.log("PLATFORM_ORGANIZATION_DELETED", "Organization", id, o.getName(), null, null);
        return ApiResponse.ok(null);
    }

    @GetMapping("/subscriptions")
    public ApiResponse<List<Map<String, Object>>> subscriptionsList() {
        return ApiResponse.list(jdbc.queryForList("select o.name as organization, p.code as plan, s.status, s.billing_cycle, s.current_period_end, s.cancel_at_period_end from subscriptions s join organizations o on o.id = s.organization_id join plans p on p.id = s.plan_id order by s.created_at desc"));
    }

    @GetMapping("/payments")
    public ApiResponse<List<Map<String, Object>>> paymentsList() {
        return ApiResponse.list(jdbc.queryForList("select b.invoice_number, o.name as organization, b.amount, b.currency, b.status, b.due_date, b.paid_at from billing_records b join organizations o on o.id = b.organization_id order by b.created_at desc limit 500"));
    }

    @GetMapping("/users")
    public ApiResponse<List<Map<String, Object>>> usersList(@RequestParam(required = false) String q) {
        String sql = "select u.id, u.name, u.email, u.status, u.is_platform_admin, u.last_login_at, u.created_at, (select count(*) from organization_memberships m where m.user_id = u.id) as organizations from users u" +
                (q == null || q.isBlank() ? "" : " where lower(u.email) like lower(?) or lower(u.name) like lower(?)") + " order by u.created_at desc";
        return ApiResponse.list(q == null || q.isBlank() ? jdbc.queryForList(sql) : jdbc.queryForList(sql, "%" + q + "%", "%" + q + "%"));
    }

    @PostMapping("/users/{id}/status")
    @Transactional
    public ApiResponse<Void> userStatus(@PathVariable UUID id, @RequestBody Map<String, String> body) {
        User u = users.findById(id).orElseThrow(() -> ApiException.notFound("User"));
        u.setStatus(body.getOrDefault("status", "ACTIVE").toUpperCase());
        audit.log("PLATFORM_USER_STATUS", "User", id, u.getEmail(), null, null);
        return ApiResponse.ok(null);
    }

    @GetMapping("/ai-usage")
    public ApiResponse<List<Map<String, Object>>> aiUsage() {
        return ApiResponse.list(jdbc.queryForList("select o.name as organization, a.provider, a.model, count(*) as calls, sum(a.tokens_in + a.tokens_out) as tokens, round(sum(a.cost_usd),4) as cost_usd, round(100.0 * sum(case when a.success then 1 else 0 end) / count(*), 1) as success_pct from ai_usage_records a join organizations o on o.id = a.organization_id group by 1,2,3 order by cost_usd desc"));
    }

    @GetMapping("/infrastructure")
    public ApiResponse<Map<String, Object>> infrastructure() {
        Runtime rt = Runtime.getRuntime();
        Map<String, Object> m = new java.util.LinkedHashMap<>();
        m.put("heapUsedMb", (rt.totalMemory() - rt.freeMemory()) / 1048576);
        m.put("heapMaxMb", rt.maxMemory() / 1048576);
        m.put("processors", rt.availableProcessors());
        m.put("activeThreads", Thread.activeCount());
        m.put("database", jdbc.queryForObject("select version()", String.class));
        m.put("uptimeSeconds", java.lang.management.ManagementFactory.getRuntimeMXBean().getUptime() / 1000);
        return ApiResponse.ok(m);
    }

    @GetMapping("/jobs")
    public ApiResponse<List<JobRunRow>> jobs() {
        return ApiResponse.list(jobs.findTop50ByOrderByStartedAtDesc().stream().map(j -> new JobRunRow(j.getJobType(), j.getStatus(), j.getStartedAt(), j.getFinishedAt(), j.getResult(), j.getErrorMessage())).toList());
    }
    public record JobRunRow(String jobType, String status, Instant startedAt, Instant finishedAt, String result, String error) {}

    @GetMapping("/support")
    public ApiResponse<List<Map<String, Object>>> support() {
        return ApiResponse.list(jdbc.queryForList("select t.id, coalesce(o.name, '—') as organization, t.subject, t.status, t.priority, t.created_at from support_tickets t left join organizations o on o.id = t.organization_id order by t.created_at desc"));
    }

    @PostMapping("/support/{id}/status")
    public ApiResponse<Void> supportStatus(@PathVariable UUID id, @RequestBody Map<String, String> body) {
        var t = tickets.findById(id).orElseThrow(() -> ApiException.notFound("Ticket"));
        t.setStatus(body.getOrDefault("status", "OPEN").toUpperCase());
        if (body.containsKey("priority")) t.setPriority(body.get("priority").toUpperCase());
        tickets.save(t);
        return ApiResponse.ok(null);
    }

    @GetMapping("/audit-logs")
    public ApiResponse<List<Map<String, Object>>> auditLogs() {
        return ApiResponse.list(jdbc.queryForList("select a.created_at, coalesce(o.name, 'Platform') as organization, a.actor_name, a.action, a.entity_type, a.entity_label, a.ip_address from audit_logs a left join organizations o on o.id = a.organization_id order by a.created_at desc limit 1000"));
    }

    @GetMapping("/settings")
    public ApiResponse<Map<String, Object>> settings() {
        Map<String, Object> m = new java.util.LinkedHashMap<>();
        jdbc.queryForList("select key, value from platform_settings").forEach(r -> { try { m.put((String) r.get("key"), json.readTree((String) r.get("value"))); } catch (Exception e) { m.put((String) r.get("key"), r.get("value")); } });
        return ApiResponse.ok(m);
    }

    @PutMapping("/settings")
    @Transactional
    public ApiResponse<Map<String, Object>> putSettings(@Valid @RequestBody PlatformSettings s) {
        jdbc.update("insert into platform_settings(key, value, updated_at) values (?, ?::jsonb, now()) on conflict (key) do update set value = excluded.value, updated_at = now()", s.key(), json.valueToTree(s.value()).toString());
        audit.log("PLATFORM_SETTING_CHANGED", "PlatformSetting", null, s.key(), null, null);
        return settings();
    }

    @org.springframework.web.bind.annotation.PostMapping("/support")
    public ApiResponse<com.revcheck.administration.entity.SupportTicket> openTicket(@RequestBody Map<String, String> body) {
        var t = new com.revcheck.administration.entity.SupportTicket();
        t.setOrganizationId(UserPrincipal.current().organizationId());
        t.setUserId(UserPrincipal.current().userId());
        t.setSubject(body.getOrDefault("subject", "Support request"));
        t.setBody(body.get("body"));
        return ApiResponse.ok(tickets.save(t));
    }

    private long count(String sql) { Long r = jdbc.queryForObject(sql, Long.class); return r == null ? 0 : r; }
    private java.math.BigDecimal dec(String sql) { java.math.BigDecimal r = jdbc.queryForObject(sql, java.math.BigDecimal.class); return r == null ? java.math.BigDecimal.ZERO : r; }
}
