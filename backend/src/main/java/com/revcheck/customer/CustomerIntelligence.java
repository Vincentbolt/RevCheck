package com.revcheck.customer;

import com.revcheck.customer.entity.Customer;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Evidence-based customer intelligence: every indicator is derived from the customer's own
 * orders, discrepancies and change requests. No opaque "risk score" is produced.
 */
@Service
@RequiredArgsConstructor
public class CustomerIntelligence {
    private final JdbcTemplate jdbc;

    public record View(int totalOrders, BigDecimal totalOrderValue, String currency, BigDecimal avgMarginPct,
                       int ordersWithDiscrepancies, BigDecimal discrepancyRatePct, int revisionCount, BigDecimal revisionRatePct,
                       int changeRequests, BigDecimal additionalWorkRequested, BigDecimal approvedAdditionalCharges,
                       int pendingCommercialDecisions, BigDecimal financialExposure, List<Map<String, Object>> marginLossReasons,
                       List<Map<String, Object>> recentFindings, String evidenceNote) {}

    @Transactional(readOnly = true)
    public View forCustomer(Customer c, int months) {
        UUID org = c.getOrganizationId();
        UUID id = c.getId();
        Integer totalOrders = one("select count(*) from purchase_orders where organization_id = ? and customer_id = ?", org, id);
        BigDecimal totalValue = dec("select coalesce(sum(total),0) from purchase_orders where organization_id = ? and customer_id = ?", org, id);
        Integer withDisc = one("select count(distinct purchase_order_id) from discrepancies where organization_id = ? and customer_id = ?", org, id);
        Integer revisions = one("select count(*) from purchase_orders where organization_id = ? and customer_id = ? and revision_label <> 'ORIGINAL'", org, id);
        Integer changeCount = one("select count(*) from change_requests where organization_id = ? and customer_id = ?", org, id);
        BigDecimal addlWork = dec("select coalesce(sum(additional_cost),0) from change_requests where organization_id = ? and customer_id = ?", org, id);
        BigDecimal approved = dec("select coalesce(sum(approved_price),0) from change_requests where organization_id = ? and customer_id = ? and approved_price is not null", org, id);
        Integer pending = one("select count(*) from change_requests where organization_id = ? and customer_id = ? and status in ('DETECTED','UNDER_REVIEW','COSTING_REQUIRED','PENDING_INTERNAL_APPROVAL','CUSTOMER_APPROVAL_PENDING')", org, id);
        Integer pendingFlows = one("select count(*) from approval_flows where organization_id = ? and status = 'PENDING' and entity_id in (select id from purchase_orders where customer_id = ?)", org, id);
        BigDecimal exposure = dec("select coalesce(sum(financial_impact),0) from discrepancies where organization_id = ? and customer_id = ? and status not in ('RESOLVED','REJECTED','ACCEPTED')", org, id);
        BigDecimal avgMargin = dec("select coalesce(avg(margin_current_pct),0) from profitability_snapshots where organization_id = ? and purchase_order_id in (select id from purchase_orders where customer_id = ?) and snapshot_type = 'CURRENT'", org, id);
        List<Map<String, Object>> reasons = jdbc.queryForList(
                "select category, count(*) as findings, coalesce(sum(financial_impact),0) as impact from discrepancies where organization_id = ? and customer_id = ? group by category order by impact desc", org, id);
        List<Map<String, Object>> recent = jdbc.queryForList(
                "select number, title, severity, status, financial_impact, created_at from discrepancies where organization_id = ? and customer_id = ? order by created_at desc limit 8", org, id);
        int t = totalOrders == null ? 0 : totalOrders;
        return new View(t, totalValue, c.getCurrency(), avgMargin.setScale(2, RoundingMode.HALF_UP),
                withDisc, pct(withDisc, t), revisions, pct(revisions, t), changeCount, addlWork, approved, pending + pendingFlows, exposure, reasons, recent,
                "All figures are calculated from this customer's purchase orders, discrepancies and change requests in RevCheck.");
    }

    private BigDecimal pct(Integer n, int total) {
        return total == 0 ? BigDecimal.ZERO : BigDecimal.valueOf(n == null ? 0 : n).multiply(BigDecimal.valueOf(100)).divide(BigDecimal.valueOf(total), 2, RoundingMode.HALF_UP);
    }

    private Integer one(String sql, Object... args) { Integer r = jdbc.queryForObject(sql, Integer.class, args); return r == null ? 0 : r; }
    private BigDecimal dec(String sql, Object... args) { BigDecimal r = jdbc.queryForObject(sql, BigDecimal.class, args); return r == null ? BigDecimal.ZERO : r; }
}
