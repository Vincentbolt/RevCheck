package com.revcheck.verification;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.revcheck.approvals.ApprovalService;
import com.revcheck.common.exception.ApiException;
import com.revcheck.common.service.SequenceService;
import com.revcheck.financial.FinancialCalculator;
import com.revcheck.orders.OrderLineCostRepository;
import com.revcheck.orders.PurchaseOrderLineRepository;
import com.revcheck.orders.PurchaseOrderRepository;
import com.revcheck.orders.entity.OrderLineCost;
import com.revcheck.orders.entity.PurchaseOrder;
import com.revcheck.orders.entity.PurchaseOrderLine;
import com.revcheck.organization.AuditService;
import com.revcheck.organization.NotificationService;
import com.revcheck.organization.DepartmentRepository;
import com.revcheck.organization.entity.Department;
import com.revcheck.product.MaterialRepository;
import com.revcheck.product.ProductRepository;
import com.revcheck.product.entity.Material;
import com.revcheck.product.entity.Product;
import com.revcheck.quotation.QuotationLineRepository;
import com.revcheck.quotation.AgreedQuote;
import com.revcheck.quotation.entity.QuotationVersion;
import com.revcheck.quotation.entity.QuotationLine;
import com.revcheck.security.Role;
import com.revcheck.security.UserPrincipal;
import com.revcheck.verification.entity.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.math.BigDecimal;

@Service
@RequiredArgsConstructor
public class VerificationService {
    private final com.revcheck.common.PackSizes packs;
    private final PurchaseOrderRepository orders;
    private final PurchaseOrderLineRepository poLines;
    private final OrderLineCostRepository costs;
    private final AgreedQuote agreed;
    private final QuotationLineRepository quotationLines;
    private final VerificationSessionRepository sessions;
    private final DiscrepancyRepository discrepancies;
    private final BusinessRuleRepository rules;
    private final ProfitabilitySnapshotRepository snapshots;
    private final MaterialRepository materials;
    private final ProductRepository products;
    private final DepartmentRepository departments;
    private final ProfitabilityService profitability;
    private final ApprovalService approvals;
    private final NotificationService notifications;
    private final SequenceService sequences;
    private final AuditService audit;
    private final ObjectMapper json;
    private final com.revcheck.authentication.OrganizationRepository organizations;

    public record Result(VerificationSession session, List<Discrepancy> discrepancies, ProfitabilitySnapshot snapshot, List<ComparisonRow> comparison) {}
    public record ComparisonRow(QuotationLine quoted, PurchaseOrderLine received, String matchStatus, BigDecimal similarity) {}

    /** Runs a full verification of the order against its pinned customer-accepted version. */
    @Transactional
    public Result verify(UUID purchaseOrderId) {
        PurchaseOrder po = orders.findById(purchaseOrderId).orElseThrow(() -> ApiException.notFound("Purchase order"));
        UUID org = po.getOrganizationId();
        if (po.getQuotationId() == null) {
            throw ApiException.badRequest("Link the order to a quotation before verification (or create a quotation for this customer).");
        }
        QuotationVersion qv = agreed.pinned(po);
        List<QuotationLine> ql = quotationLines.findByQuotationVersionIdOrderBySortOrderAsc(qv.getId());
        List<PurchaseOrderLine> pl = poLines.findByPurchaseOrderIdOrderBySortOrderAsc(po.getId());
        Map<UUID, OrderLineCost> cm = new HashMap<>();
        for (OrderLineCost c : costs.findByPurchaseOrderLineIdIn(pl.stream().map(PurchaseOrderLine::getId).toList())) cm.put(c.getPurchaseOrderLineId(), c);
        Map<String, BusinessRule> ruleMap = new HashMap<>();
        for (BusinessRule r : rules.findByOrganizationIdOrderByCategoryAscCodeAsc(org)) ruleMap.put(r.getCode(), r);
        // A transient default adapts immediately, without rewriting any organisation overrides.
        ruleMap.computeIfAbsent("PRICE_VARIANCE", code -> {
            String industry = organizations.findById(org).map(o -> o.getIndustry()).orElse("");
            BusinessRule rule = new BusinessRule();
            rule.setActive(true);
            rule.setSeverity("CRITICAL");
            rule.setTolerancePct(BusinessRuleService.industryTolerance(industry, code, new BigDecimal("0.5")));
            return rule;
        });
        Map<UUID, Material> mat = new HashMap<>();
        materials.findByOrganizationId(org).forEach(m -> mat.put(m.getId(), m));
        Map<UUID, Product> prod = new HashMap<>();
        products.findByOrganizationId(org).forEach(p -> prod.put(p.getId(), p));

        // Deterministic line matching
        List<Map.Entry<LineMatcher.Candidate, QuotationLine>> quoted = new ArrayList<>();
        for (QuotationLine l : ql) quoted.add(Map.entry(new LineMatcher.Candidate(l.getProductId() == null ? null : l.getProductId().toString(), l.getPartNumber(), l.getCustomerPartNumber(), l.getDescription()), l));
        List<Map.Entry<LineMatcher.Candidate, PurchaseOrderLine>> received = new ArrayList<>();
        for (PurchaseOrderLine l : pl) received.add(Map.entry(new LineMatcher.Candidate(l.getProductId() == null ? null : l.getProductId().toString(), l.getPartNumber(), l.getCustomerPartNumber(), l.getDescription()), l));
        List<LineMatcher.Match<QuotationLine, PurchaseOrderLine>> matches = LineMatcher.match(quoted, received);

        VerificationSession session = new VerificationSession();
        session.setPurchaseOrderId(po.getId());
        session.setQuotationVersionId(qv.getId());
        session.setMode("RULES");
        session.setStatus("RUNNING");
        session.setStartedAt(java.time.Instant.now());
        session.setCreatedBy(UserPrincipal.current().userId());
        sessions.save(session);

        // Supersede open discrepancies from earlier sessions (history retained)
        List<Discrepancy> previous = discrepancies.findByPurchaseOrderIdOrderByCreatedAtAsc(po.getId());
        for (Discrepancy d : previous) {
            if (!Set.of("RESOLVED", "REJECTED", "ACCEPTED", "SUPERSEDED").contains(d.getStatus())) { d.setStatus("SUPERSEDED"); d.setResolutionNote("Superseded by re-verification " + session.getId()); }
        }

        List<VerificationEngine.Finding> findings = VerificationEngine.run(new VerificationEngine.Input(qv, ql, po, pl, cm, ruleMap, mat, prod, null, Map.of(), matches), packs.list(po.getCustomerId()));
        // Margin finding (derived, uses the calculator) — never double-counted in totals
        ProfitabilitySnapshot snap = profitability.snapshot(po, qv, cm, pl, "CURRENT");
        orgSettings(org).ifPresent(marginTarget -> {
            BigDecimal target = marginTarget;
            if (snap.getMarginCurrentPct().compareTo(target) < 0) {
                BigDecimal gap = FinancialCalculator.money(snap.getRevisedRevenue().multiply(target.subtract(snap.getMarginCurrentPct())).divide(FinancialCalculator.HUNDRED, java.math.MathContext.DECIMAL128));
                findings.add(new VerificationEngine.Finding("FINANCIAL", "marginPct", "Expected margin below the configured target",
                        "Current expected gross margin " + snap.getMarginCurrentPct().setScale(2, java.math.RoundingMode.HALF_UP) + "% is below the organization target of " + target + "%.",
                        target.toPlainString() + "%", snap.getMarginCurrentPct().toPlainString() + "%", snap.getMarginCurrentPct().subtract(target), gap, "DERIVED", "CRITICAL",
                        new BigDecimal("1.00"), Map.of("quotedMarginPct", snap.getMarginOriginalPct(), "currentMarginPct", snap.getMarginCurrentPct(), "deteriorationPts", snap.getMarginDeteriorationPts()),
                        "Review the contributing discrepancies, recover costs through change requests or renegotiate price before accepting the order.", "MARGIN_BELOW_TARGET", "FINANCE_MANAGER", "FINANCE", null, null, null));
            }
        });

        Map<String, UUID> deptByCode = new HashMap<>();
        for (Department d : departments.findByOrganizationIdOrderByCode(org)) deptByCode.put(d.getCode().toUpperCase(), d.getId());
        List<Discrepancy> created = new ArrayList<>();
        int critical = 0;
        BigDecimal totalImpact = BigDecimal.ZERO;
        for (VerificationEngine.Finding f : findings) {
            Discrepancy d = new Discrepancy();
            d.setNumber(sequences.next(org, "DISC"));
            d.setPurchaseOrderId(po.getId());
            d.setVerificationSessionId(session.getId());
            d.setQuotationLineId(f.quotationLineId());
            d.setPurchaseOrderLineId(f.poLineId());
            d.setProductId(f.productId());
            d.setCustomerId(po.getCustomerId());
            d.setCategory(f.category());
            d.setFieldName(f.fieldName());
            d.setTitle(f.title());
            d.setDescription(f.description());
            d.setExpectedValue(f.expected());
            d.setReceivedValue(f.received());
            d.setDifferenceValue(f.difference());
            d.setFinancialImpact(f.financialImpact());
            d.setImpactType(f.impactType());
            d.setSeverity(f.severity());
            d.setConfidence(f.confidence());
            d.setEvidence(json.valueToTree(f.evidence()));
            d.setRecommendedAction(f.recommendedAction());
            d.setRuleCode(f.ruleCode());
            d.setDepartmentId(f.departmentCode() == null ? null : deptByCode.get(f.departmentCode().toUpperCase()));
            d.setDueDate(java.time.LocalDate.now().plusDays("CRITICAL".equals(f.severity()) ? 2 : "HIGH".equals(f.severity()) ? 5 : 10));
            discrepancies.save(d);
            created.add(d);
            if ("CRITICAL".equals(f.severity())) critical++;
            if ("CALCULATED".equals(f.impactType())) totalImpact = totalImpact.add(f.financialImpact());
        }
        session.setLinesCompared(pl.size());
        session.setFieldsCompared(findings.size() + 7);
        session.setDiscrepanciesFound(created.size());
        session.setCriticalCount(critical);
        session.setTotalFinancialImpact(FinancialCalculator.money(totalImpact));
        session.setStatus("COMPLETED");
        session.setCompletedAt(java.time.Instant.now());
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("quotedLines", ql.size()); summary.put("orderLines", pl.size()); summary.put("matchedLines", matches.size());
        summary.put("bySeverity", created.stream().collect(java.util.stream.Collectors.groupingBy(Discrepancy::getSeverity, java.util.stream.Collectors.counting())));
        summary.put("byCategory", created.stream().collect(java.util.stream.Collectors.groupingBy(Discrepancy::getCategory, java.util.stream.Collectors.counting())));
        summary.put("quotationVersion", qv.getVersion());
        session.setSummary(json.valueToTree(summary));
        sessions.save(session);

        String risk = critical > 0 || (snap.getMarginCurrentPct().signum() < 0) ? "CRITICAL" : created.stream().anyMatch(d -> "HIGH".equals(d.getSeverity())) ? "HIGH" : created.stream().anyMatch(d -> "MEDIUM".equals(d.getSeverity())) ? "MEDIUM" : created.isEmpty() ? "NONE" : "LOW";
        po.setRiskLevel("NONE".equals(risk) ? "LOW" : risk);
        po.setVerificationStatus("VERIFIED");
        if ("RECEIVED".equals(po.getStatus())) po.setStatus("VERIFIED");
        orders.save(po);

        List<ComparisonRow> rows = new ArrayList<>();
        Set<UUID> matchedPo = new HashSet<>();
        for (LineMatcher.Match<QuotationLine, PurchaseOrderLine> m : matches) {
            matchedPo.add(m.right().getId());
            boolean mismatch = created.stream().anyMatch(d -> m.left().getId().equals(d.getQuotationLineId()));
            rows.add(new ComparisonRow(m.left(), m.right(), mismatch ? "MISMATCH" : "MATCHED", m.confidence()));
            PurchaseOrderLine l = m.right();
            l.setQuotationLineId(m.left().getId());
            l.setMatchStatus(mismatch ? "MISMATCH" : "MATCHED");
            l.setMatchConfidence(m.confidence());
            poLines.save(l);
        }
        for (QuotationLine l : ql) if (matches.stream().noneMatch(m -> m.left().getId().equals(l.getId()))) rows.add(new ComparisonRow(l, null, "MISSING", null));
        for (PurchaseOrderLine l : pl) if (!matchedPo.contains(l.getId())) { rows.add(new ComparisonRow(null, l, "EXTRA", null)); l.setQuotationLineId(null); l.setMatchConfidence(null); l.setMatchStatus("EXTRA"); poLines.save(l); }

        audit.log("ORDER_VERIFIED", "PurchaseOrder", po.getId(), po.getNumber(), null, null);
        if (critical > 0 || !created.isEmpty()) {
            notifications.pushRoles(org, NotificationService.roles(Role.SALES_MANAGER, Role.OWNER), "VERIFICATION_COMPLETED",
                    "Verification completed: " + po.getNumber(), created.size() + " finding(s), " + critical + " critical. Open the order to review.", "/orders/" + po.getId());
        }
        return new Result(session, created, snap, rows);
    }

    private Optional<java.math.BigDecimal> orgSettings(UUID org) {
        return organizations.findById(org).map(com.revcheck.authentication.entity.Organization::getDefaultProfitMarginPct);
    }

    public long openCriticalCount(UUID poId) { return discrepancies.openCritical(poId); }
    public long openDiscrepancyCount(UUID poId) { return discrepancies.openCount(poId); }

    public Optional<ProfitabilitySnapshot> latestSnapshot(UUID poId) { return snapshots.findTopByPurchaseOrderIdAndSnapshotTypeOrderByCreatedAtDesc(poId, "CURRENT"); }

    @Transactional(readOnly = true)
    public List<VerificationSession> sessions(UUID poId) { return sessions.findByPurchaseOrderIdOrderByCreatedAtDesc(poId); }

    @Transactional(readOnly = true)
    public List<Discrepancy> discrepanciesFor(UUID poId) { return discrepancies.findByPurchaseOrderIdOrderByCreatedAtAsc(poId); }

    @Transactional(readOnly = true)
    public List<ProfitabilitySnapshot> snapshots(UUID poId) { return snapshots.findByPurchaseOrderIdOrderByCreatedAtDesc(poId); }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> comparison(UUID poId) {
        PurchaseOrder po = orders.findById(poId).orElseThrow(() -> ApiException.notFound("Purchase order"));
        if (po.getQuotationId() == null) return List.of();
        if (po.getAgreedVersion() == null) return List.of();
        QuotationVersion qv = agreed.pinned(po);
        List<Map<String, Object>> rows = new ArrayList<>();
        Map<UUID, QuotationLine> ql = new LinkedHashMap<>();
        for (QuotationLine l : quotationLines.findByQuotationVersionIdOrderBySortOrderAsc(qv.getId())) ql.put(l.getId(), l);
        List<PurchaseOrderLine> pl = poLines.findByPurchaseOrderIdOrderBySortOrderAsc(poId);
        Set<UUID> used = new HashSet<>();
        for (PurchaseOrderLine l : pl) {
            QuotationLine q = l.getQuotationLineId() == null ? null : ql.get(l.getQuotationLineId());
            if (q != null) used.add(q.getId());
            rows.add(row(q, l));
        }
        for (QuotationLine q : ql.values()) if (!used.contains(q.getId())) rows.add(row(q, null));
        return rows;
    }

    private Map<String, Object> row(QuotationLine q, PurchaseOrderLine l) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("quotationLine", q); m.put("orderLine", l); m.put("matchStatus", l == null ? "MISSING" : l.getMatchStatus());
        return m;
    }
}
