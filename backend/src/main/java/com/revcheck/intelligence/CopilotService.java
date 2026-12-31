package com.revcheck.intelligence;

import com.revcheck.authentication.OrganizationRepository;
import com.revcheck.common.exception.ApiException;
import com.revcheck.financial.BenefitService;
import com.revcheck.security.UserPrincipal;
import com.revcheck.verification.entity.Discrepancy;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;

import java.util.*;
import java.math.BigDecimal;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * RevCheck Copilot. Natural-language questions are routed by intent to approved calculation services and
 * organization-scoped queries; the AI provider is used only for drafting/explaining text (with a template fallback).
 * The assistant never invents records: answers carry the record ids they were computed from.
 */
@Service
@RequiredArgsConstructor
public class CopilotService {
    private final JdbcTemplate jdbc;
    private final AiProperties props;
    private final BenefitService benefits;
    private final com.revcheck.verification.DiscrepancyRepository discrepancies;
    private final OrganizationRepository organizations;
    private final com.revcheck.authentication.UserRepository users;
    private final ObjectMapper json;

    public record Citation(String type, UUID id, String label, String link) {}
    public record Answer(String question, String intent, String answer, List<Map<String, Object>> records, List<Citation> citations, boolean aiAssisted, String note) {}

    private static final Pattern BELOW_MARGIN = Pattern.compile("(?i)below.*margin|margin.*(below|minimum|target)|minimum (profit )?margin");
    private static final Pattern EXPOSURE = Pattern.compile("(?i)highest.*exposure|exposure.*customer|which customer.*exposure|financial exposure");
    private static final Pattern MATERIAL = Pattern.compile("(?i)unapproved material|material change|material.*(unapproved|changed)");
    private static final Pattern PRICING = Pattern.compile("(?i)incorrect pric|wrong pric|price discrepancy|pricing");
    private static final Pattern UNBILLED = Pattern.compile("(?i)unbilled|uninvoiced|approved.*not.*invoic|not.*invoiced");
    private static final Pattern EXPLAIN = Pattern.compile("(?i)explain why|why .* critical|why .* (classified|risk)|classified as");
    private static final Pattern COMPARE = Pattern.compile("(?i)compare .* with|previous (\\d+|five|three) orders|last (\\d+|five|three) orders");
    private static final Pattern EMAIL = Pattern.compile("(?i)clarification email|draft.*email|generate.*email|email for");
    private static final Pattern REWORK = Pattern.compile("(?i)rework|most discrepancies.*(product|category)|product categor");
    private static final Pattern PROFIT = Pattern.compile("(?i)verified profit|protect(ed)? this|profit did revcheck|roi|return on investment");

    @Transactional(readOnly = true)
    public Answer ask(String question) {
        UUID org = UserPrincipal.current().organizationId();
        String q = question == null ? "" : question.trim();
        List<Map<String, Object>> records = new ArrayList<>();
        List<Citation> cites = new ArrayList<>();
        String intent = "unknown";
        String answer;
        boolean ai = false;

        if (BELOW_MARGIN.matcher(q).find()) {
            intent = "orders_below_margin";
            BigDecimal target = organizations.findById(org).map(o -> o.getDefaultProfitMarginPct()).orElse(new java.math.BigDecimal("15"));
            records = jdbc.queryForList("select p.id, p.number, c.name as customer, s.margin_original_pct as quoted_margin_pct, s.margin_current_pct as current_margin_pct, p.currency, p.total from profitability_snapshots s join purchase_orders p on p.id = s.purchase_order_id join customers c on c.id = p.customer_id where s.organization_id = ? and s.snapshot_type = 'CURRENT' and s.margin_current_pct < ? order by s.margin_current_pct", org, target);
            for (Map<String, Object> r : records) cites.add(new Citation("ORDER", (UUID) r.get("id"), String.valueOf(r.get("number")), "/orders/" + r.get("id")));
            answer = records.isEmpty() ? "No orders currently have an expected margin below your target of " + target + "%." :
                    records.size() + " order(s) have an expected margin below your target of " + target + "%. Lowest: " + records.get(0).get("number") + " at " + records.get(0).get("current_margin_pct") + "% (quoted " + records.get(0).get("quoted_margin_pct") + "%).";
        } else if (EXPOSURE.matcher(q).find()) {
            intent = "customer_exposure";
            records = jdbc.queryForList("select c.name as customer, coalesce(sum(d.financial_impact),0) as exposure, count(d.id) as findings from discrepancies d join customers c on c.id = d.customer_id where d.organization_id = ? and d.status not in ('RESOLVED','REJECTED','ACCEPTED','SUPERSEDED') group by c.name order by exposure desc limit 5", org);
            answer = records.isEmpty() ? "There is no open financial exposure recorded." : "Highest open financial exposure: " + records.get(0).get("customer") + " with " + records.get(0).get("exposure") + " across " + records.get(0).get("findings") + " finding(s). Totals sum open discrepancy impacts only and exclude derived (margin) findings.";
            records.forEach(r -> cites.add(new Citation("CUSTOMER", null, String.valueOf(r.get("customer")), "/customers")));
        } else if (MATERIAL.matcher(q).find()) {
            intent = "unapproved_material_changes";
            records = jdbc.queryForList("select d.id, d.number, d.title, d.status, d.expected_value, d.received_value, p.number as order, c.name as customer from discrepancies d join purchase_orders p on p.id = d.purchase_order_id join customers c on c.id = p.customer_id where d.organization_id = ? and d.field_name = 'materialGrade' and d.status not in ('RESOLVED','REJECTED','ACCEPTED','SUPERSEDED') order by d.created_at desc", org);
            records.forEach(r -> cites.add(new Citation("DISCREPANCY", (UUID) r.get("id"), String.valueOf(r.get("number")), "/discrepancies/" + r.get("id"))));
            answer = records.size() + " open material change(s) found." + (records.isEmpty() ? "" : " Most recent: " + records.get(0).get("number") + " on " + records.get(0).get("order") + " (" + records.get(0).get("expected_value") + " → " + records.get(0).get("received_value") + ").");
        } else if (PRICING.matcher(q).find()) {
            intent = "incorrect_pricing";
            records = jdbc.queryForList("select d.id, d.number, d.title, d.status, d.financial_impact, p.number as order from discrepancies d join purchase_orders p on p.id = d.purchase_order_id where d.organization_id = ? and d.field_name in ('unitPrice','discountPct','lineDiscount') and d.status not in ('RESOLVED','REJECTED','ACCEPTED','SUPERSEDED') order by d.financial_impact desc", org);
            records.forEach(r -> cites.add(new Citation("DISCREPANCY", (UUID) r.get("id"), String.valueOf(r.get("number")), "/discrepancies/" + r.get("id"))));
            java.math.BigDecimal total = records.stream().map(r -> (java.math.BigDecimal) r.get("financial_impact")).reduce(java.math.BigDecimal.ZERO, java.math.BigDecimal::add);
            answer = records.size() + " open pricing discrepancy(ies) with total calculated exposure " + total + ".";
        } else if (UNBILLED.matcher(q).find()) {
            intent = "approved_unbilled";
            java.math.BigDecimal amount = jdbc.queryForObject("select coalesce(sum(additional_cost),0) from change_requests where organization_id = ? and status in ('APPROVED','IMPLEMENTED') and invoice_id is null", java.math.BigDecimal.class, org);
            records = jdbc.queryForList("select cr.id, cr.number, cr.title, cr.approved_price, cr.status from change_requests cr where cr.organization_id = ? and cr.status in ('APPROVED','IMPLEMENTED') and cr.invoice_id is null", org);
            records.forEach(r -> cites.add(new Citation("CHANGE_REQUEST", (UUID) r.get("id"), String.valueOf(r.get("number")), "/change-requests/" + r.get("id"))));
            answer = records.size() + " approved change(s) are not yet invoiced. Additional cost at stake: " + amount + " (approved charges: " + records.stream().map(r -> r.get("approved_price")).filter(Objects::nonNull).reduce(java.math.BigDecimal.ZERO, (a, b) -> ((java.math.BigDecimal) a).add((java.math.BigDecimal) b)) + ").";
        } else if (REWORK.matcher(q).find()) {
            intent = "rework_by_category";
            records = jdbc.queryForList("select coalesce(pr.category, 'Uncategorised') as category, count(*) as findings from discrepancies d join purchase_order_lines l on l.id = d.purchase_order_line_id left join products pr on pr.id = l.product_id where d.organization_id = ? group by 1 order by findings desc", org);
            answer = records.isEmpty() ? "No findings linked to product categories yet." : "Product categories with the most findings: " + records;
        } else if (PROFIT.matcher(q).find()) {
            intent = "verified_profit";
            Map<String, Object> roi = benefits.roi(org);
            answer = "Verified profit protected this period: " + roi.get("verifiedProfitProtected") + ". Verified revenue recovered: " + roi.get("verifiedRevenueRecovered") + ". Subscription spend: " + roi.get("subscriptionSpend") + ". ROI: " + (roi.get("roiPct") == null ? "not yet measurable" : roi.get("roiPct") + "%") + ". Only finance-verified benefits are included.";
            cites.add(new Citation("REPORT", null, "Subscription ROI", "/reports/subscription-roi"));
        } else if (EXPLAIN.matcher(q).find()) {
            intent = "explain_order";
            String number = extractOrderNumber(q);
            List<Map<String, Object>> rows = number == null ? List.of() : jdbc.queryForList("select p.id, p.number, p.risk_level, c.name as customer from purchase_orders p join customers c on c.id = p.customer_id where p.organization_id = ? and lower(p.number) like lower(?)", org, "%" + number + "%");
            if (rows.isEmpty()) { answer = "I could not find an order matching '" + (number == null ? "your question" : number) + "'. Order numbers are case-insensitive; try the full purchase-order number."; }
            else {
                UUID poId = (UUID) rows.get(0).get("id");
                records = jdbc.queryForList("select number, title, severity, category, financial_impact, expected_value, received_value from discrepancies where organization_id = ? and purchase_order_id = ? and status not in ('RESOLVED','REJECTED','ACCEPTED','SUPERSEDED') order by case severity when 'CRITICAL' then 1 when 'HIGH' then 2 else 3 end", org, poId);
                cites.add(new Citation("ORDER", poId, String.valueOf(rows.get(0).get("number")), "/orders/" + poId));
                records.forEach(r -> cites.add(new Citation("DISCREPANCY", null, String.valueOf(r.get("number")), "/discrepancies")));
                StringBuilder sb = new StringBuilder(String.valueOf(rows.get(0).get("number"))).append(" is classified ").append(rows.get(0).get("risk_level")).append(" because of ").append(records.size()).append(" open finding(s):");
                for (Map<String, Object> r : records.subList(0, Math.min(4, records.size()))) sb.append(" · ").append(r.get("severity")).append(" — ").append(r.get("title")).append(" (").append(r.get("expected_value")).append(" → ").append(r.get("received_value")).append(")");
                answer = sb.toString();
            }
        } else if (COMPARE.matcher(q).find()) {
            intent = "compare_orders";
            String number = extractOrderNumber(q);
            List<Map<String, Object>> rows = number == null ? List.of() : jdbc.queryForList("select c.id as customer_id from purchase_orders p join customers c on c.id = p.customer_id where p.organization_id = ? and lower(p.number) like lower(?)", org, "%" + number + "%");
            if (rows.isEmpty()) answer = "Name an order to compare (e.g. 'Compare PO-2026-0447 with the previous five orders').";
            else {
                records = jdbc.queryForList("select p.number, p.total, p.currency, s.margin_original_pct, s.margin_current_pct, (select count(*) from discrepancies d where d.purchase_order_id = p.id) as findings from purchase_orders p left join profitability_snapshots s on s.purchase_order_id = p.id and s.snapshot_type = 'CURRENT' where p.customer_id = ? and p.organization_id = ? order by p.received_at desc limit 6", rows.get(0).get("customer_id"), org);
                answer = "Comparison of the most recent orders from this customer (newest first): " + records.size() + " order(s). Margins and finding counts are shown in the table.";
                records.forEach(r -> cites.add(new Citation("ORDER", null, String.valueOf(r.get("number")), "/orders")));
            }
        } else if (EMAIL.matcher(q).find()) {
            intent = "draft_email";
            answer = "Open a discrepancy and use 'Request clarification' — the email draft is generated from that finding's exact values.";
        } else {
            intent = "unhandled";
            answer = "I can answer questions about orders below target margin, customer exposure, unapproved material or pricing changes, approved-but-unbilled work, why an order is risky, comparisons with previous orders, rework by category and verified ROI. Rephrase your question using one of these topics.";
        }
        return new Answer(q, intent, answer, records, cites, ai, "Answers are computed from your organization's records in RevCheck.");
    }

    private String extractOrderNumber(String q) {
        Matcher m = Pattern.compile("\\b([A-Z]{2,6}[-/]?\\d{2,4}[-/]?\\d{2,6})\\b", Pattern.CASE_INSENSITIVE).matcher(q);
        return m.find() ? m.group(1) : null;
    }

    /** Drafts a clarification email for a discrepancy using the AI provider when configured, otherwise a deterministic template. */
    public Map<String, String> clarificationEmail(Discrepancy d) {
        List<Map<String, Object>> po = jdbc.queryForList("select p.number, c.name as customer from purchase_orders p join customers c on c.id = p.customer_id where p.id = ?", d.getPurchaseOrderId());
        String order = po.isEmpty() ? "" : String.valueOf(po.get(0).get("number"));
        String customer = po.isEmpty() ? "" : String.valueOf(po.get(0).get("customer"));
        String orgName = organizations.findById(d.getOrganizationId()).map(o -> o.getName()).orElse("We");
        if (!"fixture".equalsIgnoreCase(props.getProvider()) && !props.getApiKey().isBlank()) {
            try {
                JsonNode res = RestClient.create(props.getBaseUrl()).post().uri("/chat/completions")
                        .header("Authorization", "Bearer " + props.getApiKey()).contentType(org.springframework.http.MediaType.APPLICATION_JSON)
                        .body(Map.of("model", props.getModel(), "temperature", 0.2, "response_format", Map.of("type", "json_object"),
                                "messages", List.of(Map.of("role", "system", "content", PromptCatalog.EMAIL_SYSTEM),
                                        Map.of("role", "user", "content", "Supplier: " + orgName + "\nCustomer: " + customer + "\nOrder: " + order + "\nFinding: " + d.getTitle() + "\nDetails: " + d.getDescription() + "\nExpected: " + d.getExpectedValue() + "\nReceived: " + d.getReceivedValue()))))
                        .retrieve().body(JsonNode.class);
                String text = res.path("choices").path(0).path("message").path("content").asText(null);
                if (text != null) {
                    JsonNode parsed = json.readTree(text.replaceAll("^```(json)?\\s*", "").replaceAll("\\s*```$", ""));
                    if (parsed.hasNonNull("subject") && parsed.hasNonNull("body")) return Map.of("subject", parsed.get("subject").asText(), "body", parsed.get("body").asText(), "provider", "AI:" + props.getModel());
                }
            } catch (Exception ignored) { /* fall back to template */ }
        }
        String subject = "Clarification required — " + order + " (" + d.getFieldName().replace("([A-Za-z]+)", " $1").trim() + ")";
        String body = "Dear " + customer + " team,\n\nThank you for purchase order " + order + ". While verifying it against our quotation we noticed a difference that we would like to confirm before proceeding:\n\n"
                + "• " + d.getTitle() + "\n  Quoted: " + safe(d.getExpectedValue()) + "\n  Purchase order: " + safe(d.getReceivedValue()) + "\n\n"
                + "Could you please confirm in writing which value applies, or issue a revised purchase order? We will hold the affected scope until we hear from you.\n\n"
                + "Kind regards,\n" + orgName;
        return Map.of("subject", subject, "body", body, "provider", "TEMPLATE");
    }

    private static String safe(String s) { return s == null || s.isBlank() ? "—" : s; }
}
