package com.revcheck.reporting;

import com.revcheck.financial.BenefitService;
import com.revcheck.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.*;

/** Executive dashboard metrics — every number is aggregated from database records for the current organization. */
@Service
@RequiredArgsConstructor
public class DashboardService {
    private final JdbcTemplate jdbc;
    private final BenefitService benefits;

    public record Filters(String from, String to, UUID customerId, String risk, String status) {}

    @Transactional(readOnly = true)
    public Map<String, Object> dashboard(Filters f) {
        UUID org = UserPrincipal.current().organizationId();
        List<Object> args = new ArrayList<>(); args.add(org);
        String where = "organization_id = ?";
        if (f != null && f.from() != null && !f.from().isBlank()) { where += " and received_at >= ?::timestamptz"; args.add(f.from()); }
        if (f != null && f.to() != null && !f.to().isBlank()) { where += " and received_at <= ?::timestamptz"; args.add(f.to() + (f.to().length() == 10 ? "T23:59:59Z" : "")); }
        if (f != null && f.customerId() != null) { where += " and customer_id = ?"; args.add(f.customerId()); }
        if (f != null && f.risk() != null && !f.risk().isBlank()) { where += " and risk_level = ?"; args.add(f.risk()); }
        if (f != null && f.status() != null && !f.status().isBlank()) { where += " and status = ?"; args.add(f.status()); }
        Object[] a = args.toArray();

        Map<String, Object> kpis = new LinkedHashMap<>();
        kpis.put("ordersAnalysed", count("select count(*) from purchase_orders where " + where, a));
        String home = jdbc.queryForObject("select currency from organizations where id=?", String.class, org);
        var byCurrency = jdbc.queryForList("""
                select p.currency, sum(p.total) as amount, sum(coalesce(d.impact,0)) as exposure
                from (select id, currency, total from purchase_orders where %s) p
                left join (select purchase_order_id, sum(financial_impact) as impact from discrepancies
                    where organization_id=? and status not in ('RESOLVED','REJECTED','ACCEPTED','SUPERSEDED')
                    group by purchase_order_id) d on d.purchase_order_id=p.id
                group by p.currency order by p.currency
                """.formatted(where), java.util.stream.Stream.concat(args.stream(), java.util.stream.Stream.of(org)).toArray());
        kpis.put("byCurrency", byCurrency);
        var local = byCurrency.stream().filter(row -> home.equals(row.get("currency"))).findFirst().orElse(Map.of());
        kpis.put("totalOrderValue", local.getOrDefault("amount", BigDecimal.ZERO));
        kpis.put("financialExposure", local.getOrDefault("exposure", BigDecimal.ZERO));
        kpis.put("ordersAwaitingVerification", count("select count(*) from purchase_orders where " + where + " and verification_status = 'PENDING'", a));
        kpis.put("ordersApproved", count("select count(*) from purchase_orders where " + where + " and status in ('APPROVED','IN_PRODUCTION','COMPLETED')", a));
        kpis.put("ordersWithCritical", count("select count(distinct purchase_order_id) from discrepancies where organization_id = ? and severity = 'CRITICAL' and status not in ('RESOLVED','REJECTED','ACCEPTED','SUPERSEDED')" + " and purchase_order_id in (select id from purchase_orders where " + where + ")", prependOrg(org, a)));

        kpis.put("pendingCommercialChanges", count("select count(*) from change_requests where organization_id = ? and status in ('DETECTED','UNDER_REVIEW','COSTING_REQUIRED','PENDING_INTERNAL_APPROVAL','CUSTOMER_APPROVAL_PENDING')", org));
        var pending = jdbc.queryForList("""
                select currency, sum(approved_price) as amount, sum(additional_cost) as cost,
                       sum(approved_price - additional_cost) as contribution
                from change_requests where status in ('APPROVED','IMPLEMENTED')
                  and invoice_id is null and approved_price is not null
                  and (organization_id, purchase_order_id) in (select organization_id, id from purchase_orders where
                """ + where + ") group by currency order by currency", a);
        kpis.put("unbilledByCurrency", pending);
        kpis.put("unbilledAdditionalWork", pending.isEmpty() ? BigDecimal.ZERO :
                pending.size() == 1 ? pending.get(0).get("amount") : null);
        Map<String, Object> roi = benefits.roi(org);
        kpis.put("verifiedRevenueRecovered", roi.get("verifiedRevenueRecovered"));
        kpis.put("verifiedProfitProtected", roi.get("verifiedProfitProtected"));
        kpis.put("averageOrderMarginPct", dec("select coalesce(avg(margin_current_pct),0) from profitability_snapshots where organization_id = ? and snapshot_type = 'CURRENT'", org).setScale(2, RoundingMode.HALF_UP));
        BigDecimal avgMinutes = dec("select coalesce(extract(epoch from avg(completed_at - started_at))/60,0) from verification_sessions where organization_id = ? and status = 'COMPLETED'", org);
        kpis.put("averageVerificationMinutes", avgMinutes.setScale(2, RoundingMode.HALF_UP));
        kpis.put("pendingApprovals", count("select count(*) from approval_flows where organization_id = ? and status = 'PENDING'", org));
        BigDecimal success = dec("select case when count(*) = 0 then 0 else sum(case when success then 1 else 0 end)::numeric / count(*) * 100 end from ai_usage_records where organization_id = ?", org);
        kpis.put("aiSuccessRatePct", success.setScale(1, RoundingMode.HALF_UP));
        kpis.put("extractionOutcomes", jdbc.queryForMap("""
                select count(*) filter (where status='SUCCEEDED') as succeeded, count(*) as finished
                from extraction_jobs where organization_id=? and status in ('SUCCEEDED','FAILED')
                """, org));
        kpis.put("subscriptionRoi", roi);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("kpis", kpis);
        out.put("exposureTrend", jdbc.queryForList("select to_char(date_trunc('month', coalesce(p.order_date::timestamp, d.created_at)), 'YYYY-MM') as month, coalesce(sum(d.financial_impact),0) as exposure, count(*) as findings from discrepancies d left join purchase_orders p on p.id = d.purchase_order_id where d.organization_id = ? and d.status not in ('RESOLVED','REJECTED','ACCEPTED','SUPERSEDED') and p.currency = ? group by 1 order by 1", org, home));
        out.put("marginTrend", jdbc.queryForList("select to_char(date_trunc('month', coalesce(p.order_date::timestamp, s.created_at)), 'YYYY-MM') as month, coalesce(avg(s.margin_original_pct),0) as expected, coalesce(avg(s.margin_current_pct),0) as actual from profitability_snapshots s left join purchase_orders p on p.id = s.purchase_order_id where s.organization_id = ? and s.snapshot_type = 'CURRENT' group by 1 order by 1", org));
        out.put("discrepancyCategories", jdbc.queryForList("select category, count(*) as count from discrepancies where organization_id = ? group by category order by count desc", org));
        out.put("discrepancySeverity", jdbc.queryForList("select severity, count(*) as count from discrepancies where organization_id = ? group by severity", org));
        out.put("customerExposure", jdbc.queryForList("select c.name as customer, coalesce(sum(d.financial_impact),0) as exposure, count(d.id) as findings from discrepancies d join customers c on c.id = d.customer_id where d.organization_id = ? and d.status not in ('RESOLVED','REJECTED','ACCEPTED','SUPERSEDED') and d.purchase_order_id in (select id from purchase_orders where currency = ?) group by c.name order by exposure desc limit 8", org, home));
        out.put("recoveryTrend", jdbc.queryForList("select to_char(date_trunc('month', paid_at), 'YYYY-MM') as month, coalesce(sum(amount),0) as recovered from revenue_recoveries where organization_id = ? and status = 'PAID' and currency = ? group by 1 order by 1", org, home));
        out.put("departmentActions", jdbc.queryForList("select coalesce(dep.code, 'Unassigned') as department, count(*) as pending from discrepancies d left join departments dep on dep.id = d.department_id where d.organization_id = ? and d.status not in ('RESOLVED','REJECTED','ACCEPTED','SUPERSEDED') group by 1 order by pending desc", org));
        out.put("orderTrend", jdbc.queryForList("select to_char(date_trunc('month', order_date::timestamp), 'YYYY-MM') as month, count(*) as orders, coalesce(sum(total),0) as value from purchase_orders where organization_id = ? and currency = ? group by 1 order by 1", org, home));
        out.put("highRiskOrders", jdbc.queryForList("select p.id, p.number, p.risk_level, p.status, p.total, p.currency, c.name as customer, (select count(*) from discrepancies d where d.purchase_order_id = p.id and d.status not in ('RESOLVED','REJECTED','ACCEPTED','SUPERSEDED')) as open_findings from purchase_orders p join customers c on c.id = p.customer_id where p.organization_id = ? and p.risk_level in ('CRITICAL','HIGH') and p.status not in ('COMPLETED','CANCELLED','REJECTED') order by p.received_at desc limit 8", org));
        out.put("recentActivity", jdbc.queryForList("select action, entity_type, entity_label, actor_name, created_at from audit_logs where organization_id = ? order by created_at desc limit 12", org));
        out.put("upcomingDeliveries", jdbc.queryForList("select p.id, p.number, p.delivery_date, c.name as customer, p.total, p.currency from purchase_orders p join customers c on c.id = p.customer_id where p.organization_id = ? and p.delivery_date >= current_date and p.status not in ('COMPLETED','CANCELLED','REJECTED') order by p.delivery_date limit 8", org));
        out.put("frequentSpecChanges", jdbc.queryForList("select field_name, count(*) as count from discrepancies where organization_id = ? and category = 'TECHNICAL' group by field_name order by count desc limit 6", org));
        out.put("orderStatusCounts", jdbc.queryForList("select status, count(*) as count from purchase_orders where organization_id = ? group by status", org));
        return out;
    }

    private Object[] prependOrg(UUID org, Object[] args) {
        List<Object> result = new ArrayList<>();
        result.add(org);
        Collections.addAll(result, args);
        return result.toArray();
    }

    private long count(String sql, Object... args) { Long r = jdbc.queryForObject(sql, Long.class, args); return r == null ? 0 : r; }
    private BigDecimal dec(String sql, Object... args) { BigDecimal r = jdbc.queryForObject(sql, BigDecimal.class, args); return r == null ? BigDecimal.ZERO : r; }
}
