package com.revcheck.reporting;

import com.revcheck.common.exception.ApiException;
import com.revcheck.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayOutputStream;
import java.util.*;

/** Interactive + downloadable reports. Each report has a SQL definition scoped to the organization. */
@Service
@RequiredArgsConstructor
public class ReportService {
    private final JdbcTemplate jdbc;
    private final PdfService pdf;
    private final com.revcheck.authentication.OrganizationRepository organizations;
    private final com.revcheck.financial.BenefitService benefits;

    public record Definition(String code, String name, String description, String group) {}

    public static final List<Definition> REPORTS = List.of(
            new Definition("order-verification", "Order verification", "Every order with its verification status, findings and risk level.", "Orders"),
            new Definition("commercial-discrepancies", "Commercial discrepancies", "Price, quantity, discount and terms findings.", "Discrepancies"),
            new Definition("technical-discrepancies", "Technical discrepancies", "Material, drawing, finish and tolerance findings.", "Discrepancies"),
            new Definition("financial-exposure", "Financial exposure", "Open financial impact by order and customer.", "Finance"),
            new Definition("customer-profitability", "Customer profitability", "Revenue, cost and margin by customer.", "Profitability"),
            new Definition("product-profitability", "Product profitability", "Revenue and margin by product.", "Profitability"),
            new Definition("margin-deterioration", "Margin deterioration", "Orders whose current margin is below the quoted margin.", "Profitability"),
            new Definition("pending-changes", "Pending change requests", "Change requests awaiting costing, approval or customer decision.", "Changes"),
            new Definition("unbilled-work", "Unbilled work", "Approved additional work not yet invoiced.", "Recovery"),
            new Definition("revenue-recovery", "Revenue recovery", "Recovery records and their payment status.", "Recovery"),
            new Definition("employee-productivity", "Employee productivity", "Discrepancies resolved per employee and average resolution time.", "People"),
            new Definition("department-performance", "Department performance", "Open and resolved findings per department.", "People"),
            new Definition("approval-turnaround", "Approval turnaround times", "Average hours to decision per approver role.", "People"),
            new Definition("customer-revisions", "Customer order revision history", "Revised purchase orders per customer.", "Orders"),
            new Definition("ai-accuracy", "Extraction performance", "Job status, model confidence, tokens and cost. Confidence is not measured accuracy.", "AI"),
            new Definition("subscription-roi", "Subscription ROI", "Verified benefits versus subscription spend.", "ROI"),
            new Definition("executive-summary", "Executive management summary", "One-page view of exposure, recovery and ROI.", "Executive"),
            new Definition("audit-history", "Audit history", "Every material business event.", "Compliance"));

    public record Report(String code, String name, List<String> columns, List<Map<String, Object>> rows) {}

    @Transactional(readOnly = true)
    public Report run(String code, String from, String to, UUID customerId) {
        UUID org = UserPrincipal.current().organizationId();
        List<Object> a = new ArrayList<>(); a.add(org);
        String dateFrom = from == null || from.isBlank() ? null : from, dateTo = to == null || to.isBlank() ? null : to;
        java.util.function.Function<String, String> dated = col -> {
            StringBuilder sb = new StringBuilder();
            if (dateFrom != null) { sb.append(" and ").append(col).append(" >= ?::date"); a.add(dateFrom); }
            if (dateTo != null) { sb.append(" and ").append(col).append(" < (?::date + 1)"); a.add(dateTo); }
            if (customerId != null) {
                String field = switch(code) {
                    case "financial-exposure", "customer-profitability", "margin-deterioration", "customer-revisions", "order-verification" -> "p.customer_id";
                    case "employee-productivity", "department-performance" -> "d.customer_id";
                    case "commercial-discrepancies","technical-discrepancies","pending-changes" -> "customer_id";
                    case "product-profitability" -> "l.purchase_order_id in (select id from purchase_orders where customer_id = ?)";
                    case "unbilled-work","revenue-recovery" -> "purchase_order_id in (select id from purchase_orders where customer_id = ?)";
                    default -> throw ApiException.badRequest("Customer filter unavailable for this report.");
                };
                sb.append(" and ").append(field);
                if (!field.contains("?")) sb.append(" = ?");
                a.add(customerId);
            }
            return sb.toString();
        };
        String sql = switch (code) {
            case "order-verification" -> "select number, status, risk_level, verification_status, total, currency, received_at::date as received, (select count(*) from discrepancies d where d.purchase_order_id = p.id and d.status not in ('RESOLVED','REJECTED','ACCEPTED','SUPERSEDED')) as open_findings from purchase_orders p where organization_id = ?" + dated.apply("received_at") + " order by received_at desc";
            case "commercial-discrepancies", "technical-discrepancies" -> "select number, title, field_name, severity, status, expected_value, received_value, (select currency from purchase_orders po where po.id=discrepancies.purchase_order_id) as currency, financial_impact, impact_type, created_at::date as created from discrepancies where organization_id = ? and category = '" + ("commercial-discrepancies".equals(code) ? "COMMERCIAL" : "TECHNICAL") + "'" + dated.apply("created_at") + " order by created_at desc";
            case "financial-exposure" -> "select c.name as customer, p.number as order, p.currency, sum(d.financial_impact) as exposure, count(d.id) as findings from discrepancies d join purchase_orders p on p.id = d.purchase_order_id join customers c on c.id = p.customer_id where d.organization_id = ? and d.status not in ('RESOLVED','REJECTED','ACCEPTED','SUPERSEDED')" + dated.apply("d.created_at") + " group by 1,2,3,p.id order by exposure desc";
            case "customer-profitability" -> "select c.name as customer, p.currency, count(p.id) as orders, sum(p.total) as revenue, coalesce(avg(s.margin_current_pct),0) as avg_margin_pct, sum(s.gross_profit_current) as gross_profit from purchase_orders p join customers c on c.id = p.customer_id left join profitability_snapshots s on s.purchase_order_id = p.id and s.snapshot_type = 'CURRENT' where p.organization_id = ?" + dated.apply("p.received_at") + " group by 1,2,c.id order by revenue desc";
            case "product-profitability" -> "select pr.code as product, pr.name, count(*) as order_lines, sum(l.line_total) as revenue, coalesce(sum((select coalesce(material_cost,0)+coalesce(labour_cost,0)+coalesce(machine_cost,0)+coalesce(tooling_cost,0)+coalesce(subcontract_cost,0)+coalesce(packaging_cost,0)+coalesce(logistics_cost,0)+coalesce(overhead_cost,0) from order_line_costs where purchase_order_line_id = l.id order by created_at desc limit 1) * l.quantity),0) as cost from purchase_order_lines l join products pr on pr.id = l.product_id where l.purchase_order_id in (select id from purchase_orders where organization_id = ?)" + dated.apply("l.created_at") + " group by 1,2 order by revenue desc";
            case "margin-deterioration" -> "select p.number as order, s.margin_original_pct as quoted_margin, s.margin_current_pct as current_margin, s.margin_deterioration_pts as deterioration_pts from profitability_snapshots s join purchase_orders p on p.id = s.purchase_order_id where s.organization_id = ? and s.snapshot_type = 'CURRENT' and s.margin_deterioration_pts > 0" + dated.apply("s.created_at") + " order by s.margin_deterioration_pts desc";
            case "pending-changes" -> "select number, title, status, additional_cost, proposed_price, approved_price, currency, created_at::date as created from change_requests where organization_id = ? and status not in ('CLOSED','REJECTED','COMMERCIALLY_WAIVED','PAID')" + dated.apply("created_at") + " order by created_at desc";
            case "unbilled-work" -> "select description, amount, currency, status, created_at::date as created from revenue_recoveries where organization_id = ? and status in ('PENDING','PROPOSED','APPROVED')" + dated.apply("created_at") + " order by created_at desc";
            case "revenue-recovery" -> "select type, description, amount, currency, status, invoiced_at::date as invoiced, paid_at::date as paid from revenue_recoveries where organization_id = ?" + dated.apply("created_at") + " order by created_at desc";
            case "employee-productivity" -> "select coalesce(u.name, 'Unassigned') as employee, count(*) as resolved, round(extract(epoch from avg(d.resolved_at - d.created_at))/3600, 1) as avg_hours_to_resolve from discrepancies d left join users u on u.id = d.assigned_to where d.organization_id = ? and d.status in ('RESOLVED','ACCEPTED','REJECTED')" + dated.apply("d.created_at") + " group by 1 order by resolved desc";
            case "department-performance" -> "select coalesce(dep.code, 'Unassigned') as department, po.currency, count(*) filter (where d.status not in ('RESOLVED','REJECTED','ACCEPTED','SUPERSEDED')) as open, count(*) filter (where d.status in ('RESOLVED','ACCEPTED','REJECTED')) as closed, coalesce(sum(d.financial_impact),0) as impact from discrepancies d left join purchase_orders po on po.id=d.purchase_order_id left join departments dep on dep.id = d.department_id where d.organization_id = ?" + dated.apply("d.created_at") + " group by 1,2 order by open desc";
            case "approval-turnaround" -> "select t.role, count(*) as decided, round(extract(epoch from avg(t.decided_at - t.created_at))/3600, 1) as avg_hours, max(case when t.status = 'ESCALATED' then 1 else 0 end) as escalated from approval_tasks t join approval_flows f on f.id = t.flow_id where f.organization_id = ? and t.decided_at is not null" + dated.apply("t.created_at") + " group by 1 order by avg_hours desc";
            case "customer-revisions" -> "select c.name as customer, p.number as order, p.revision_label, p.status, p.received_at::date as received from purchase_orders p join customers c on c.id = p.customer_id where p.organization_id = ? and p.revision_label <> 'ORIGINAL'" + dated.apply("p.received_at") + " order by p.received_at desc";
            case "ai-accuracy" -> "select provider, mode, status, count(*) as jobs, round(avg(confidence)*100, 1) as avg_confidence_pct, sum(tokens_in + tokens_out) as tokens, round(sum(cost_usd), 4) as cost_usd from extraction_jobs where organization_id = ?" + dated.apply("created_at") + " group by 1,2,3 order by jobs desc";
            case "subscription-roi" -> null;
            case "executive-summary" -> "select (select coalesce(sum(financial_impact),0) from discrepancies where organization_id = ? and status not in ('RESOLVED','REJECTED','ACCEPTED','SUPERSEDED')) as open_exposure, (select coalesce(sum(amount),0) from revenue_recoveries where organization_id = ? and status = 'PAID') as recovered, (select coalesce(sum(amount),0) from benefit_records where organization_id = ? and status = 'VERIFIED') as verified_benefits, (select coalesce(sum(amount),0) from billing_records where organization_id = ? and status = 'PAID') as subscription_spend, (select count(*) from purchase_orders where organization_id = ?) as orders, (select count(*) from change_requests where organization_id = ? and status not in ('CLOSED','REJECTED','COMMERCIALLY_WAIVED','PAID')) as open_changes";
            case "audit-history" -> "select created_at, actor_name, action, entity_type, entity_label from audit_logs where organization_id = ?" + dated.apply("created_at") + " order by created_at desc limit 5000";
            default -> throw ApiException.notFound("Report");
        };
        List<Map<String, Object>> rows;
        if ("subscription-roi".equals(code)) rows = List.of(benefits.roi(org));
        else if ("executive-summary".equals(code) && benefits.needsCurrencyReview(org))
            rows = jdbc.queryForList("""
                    select p.currency, count(*) as orders, sum(p.total) as order_value,
                        sum(coalesce((select sum(d.financial_impact) from discrepancies d where d.purchase_order_id=p.id
                        and d.status not in ('RESOLVED','REJECTED','ACCEPTED','SUPERSEDED')),0)) as open_exposure
                    from purchase_orders p where p.organization_id=? group by p.currency order by p.currency
                    """, org);
        else if ("executive-summary".equals(code)) rows = jdbc.queryForList(sql, org, org, org, org, org, org);
        else rows = jdbc.queryForList(sql, a.toArray());
        Definition def = REPORTS.stream().filter(r -> r.code().equals(code)).findFirst().orElseThrow(() -> ApiException.notFound("Report"));
        List<String> cols = rows.isEmpty() ? List.of() : new ArrayList<>(rows.get(0).keySet());
        return new Report(code, def.name(), cols, rows);
    }

    public byte[] csv(Report r) {
        StringBuilder sb = new StringBuilder();
        sb.append(String.join(",", r.columns().stream().map(c -> "\"" + c + "\"").toList())).append('\n');
        for (Map<String, Object> row : r.rows()) sb.append(String.join(",", r.columns().stream().map(c -> escape(row.get(c))).toList())).append('\n');
        return sb.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8);
    }

    public byte[] xlsx(Report r) throws Exception {
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = wb.createSheet(sanitize(r.name()));
            CellStyle head = wb.createCellStyle(); org.apache.poi.ss.usermodel.Font f = wb.createFont(); f.setBold(true); head.setFont(f);
            Row h = sheet.createRow(0);
            for (int i = 0; i < r.columns().size(); i++) { Cell c = h.createCell(i); c.setCellValue(r.columns().get(i)); c.setCellStyle(head); }
            int rIdx = 1;
            for (Map<String, Object> row : r.rows()) {
                Row rw = sheet.createRow(rIdx++);
                for (int i = 0; i < r.columns().size(); i++) {
                    Object v = row.get(r.columns().get(i));
                    Cell c = rw.createCell(i);
                    if (v instanceof Number n) c.setCellValue(n.doubleValue()); else if (v != null) c.setCellValue(String.valueOf(v));
                }
            }
            for (int i = 0; i < r.columns().size(); i++) sheet.setColumnWidth(i, 18 * 256);
            wb.write(out);
            return out.toByteArray();
        }
    }

    public byte[] pdf(Report r, String orgName) {
        List<List<Object>> rows = new ArrayList<>();
        for (Map<String, Object> row : r.rows()) { List<Object> l = new ArrayList<>(); for (String c : r.columns()) l.add(row.get(c)); rows.add(l); }
        return pdf.table(r.name(), r.rows().size() + " row(s)", orgName, r.columns(), rows, "Generated by RevCheck from live records.");
    }

    private static String escape(Object v) { if (v == null) return ""; return "\"" + String.valueOf(v).replace("\"", "\"\"") + "\""; }
    private static String sanitize(String s) { return s.replaceAll("[^A-Za-z0-9]", "_"); }
}
