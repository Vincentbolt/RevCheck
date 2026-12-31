package com.revcheck.quotation;

import com.revcheck.approvals.ApprovalCompletedEvent;
import com.revcheck.approvals.ApprovalService;
import com.revcheck.common.exception.ApiException;
import com.revcheck.common.service.SequenceService;
import com.revcheck.customer.entity.Customer;
import com.revcheck.customer.CustomerRepository;
import com.revcheck.financial.FinancialCalculator;
import com.revcheck.organization.AuditService;
import com.revcheck.product.entity.Product;
import com.revcheck.product.ProductRepository;
import com.revcheck.quotation.entity.*;
import com.revcheck.reporting.PdfService;
import com.revcheck.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;

@Service
@RequiredArgsConstructor
public class QuotationService {
    private final QuotationRepository quotations;
    private final QuotationVersionRepository versions;
    private final QuotationLineRepository lines;
    private final CustomerRepository customers;
    private final ProductRepository products;
    private final ApprovalService approvals;
    private final SequenceService sequences;
    private final AuditService audit;
    private final PdfService pdf;

    public record LineInput(UUID productId, String description, String partNumber, String customerPartNumber, String materialGrade,
                            String drawingNumber, String drawingRevision, String tolerances, String finish, String processNotes,
                            BigDecimal quantity, String unit, BigDecimal unitPrice, BigDecimal discountPct, BigDecimal unitCost) {}
    public record VersionInput(String currency, BigDecimal discountPct, BigDecimal taxPct, BigDecimal shippingCharge, BigDecimal toolingCharge,
                               BigDecimal packagingCharge, LocalDate validUntil, Integer paymentTermsDays, Integer deliveryDays, String deliveryLocation,
                               String incoterms, String freightResponsibility, String packagingInstructions, String termsText, String revisionNote,
                               BigDecimal targetMarginPct, List<LineInput> lines) {}
    public record Detail(Quotation quotation, Customer customer, List<QuotationVersion> versions, QuotationVersion current, List<QuotationLine> lines, List<Map<String, Object>> approvalHistory) {}

    // ───────────────────────── Create / update ─────────────────────────

    @Transactional
    public Quotation create(UUID customerId, VersionInput input) {
        UUID org = UserPrincipal.current().organizationId();
        Customer customer = customers.findById(customerId).orElseThrow(() -> ApiException.notFound("Customer"));
        Quotation q = new Quotation();
        q.setCustomerId(customerId);
        q.setNumber(sequences.next(org, "QT"));
        q.setCurrency(input.currency() == null ? customer.getCurrency() : input.currency().toUpperCase());
        q.setTargetMarginPct(input.targetMarginPct());
        q.setCreatedBy(UserPrincipal.current().userId());
        quotations.save(q);
        QuotationVersion v = new QuotationVersion();
        v.setQuotationId(q.getId());
        v.setVersion(1);
        v.setCreatedBy(UserPrincipal.current().userId());
        v.setCurrency(q.getCurrency());
        versions.save(v); // assigns the id before lines reference it
        applyVersion(v, input);
        versions.save(v);
        audit.log("QUOTATION_CREATED", "Quotation", q.getId(), q.getNumber(), null, null);
        return q;
    }

    @Transactional
    public QuotationVersion updateDraft(UUID quotationId, VersionInput input) {
        Quotation q = require(quotationId);
        QuotationVersion v = versions.findTopByQuotationIdOrderByVersionDesc(q.getId()).orElseThrow(() -> ApiException.notFound("Quotation version"));
        if (!"DRAFT".equals(v.getStatus())) throw ApiException.conflict("NOT_DRAFT", "Only draft versions can be edited. Create a revision instead.");
        lines.deleteByQuotationVersionId(v.getId());
        applyVersion(v, input);
        if (input.currency() != null) q.setCurrency(input.currency().toUpperCase());
        if (input.targetMarginPct() != null) q.setTargetMarginPct(input.targetMarginPct());
        versions.save(v);
        return v;
    }

    /** Creates a new draft version copying the latest version; the previous version is preserved unchanged. */
    @Transactional
    public QuotationVersion revise(UUID quotationId, String note) {
        Quotation q = require(quotationId);
        QuotationVersion latest = versions.findTopByQuotationIdOrderByVersionDesc(q.getId()).orElseThrow();
        int newVersion = q.getCurrentVersion() + 1;
        QuotationVersion v = new QuotationVersion();
        v.setQuotationId(q.getId());
        v.setVersion(newVersion);
        v.setStatus("DRAFT");
        v.setCurrency(latest.getCurrency());
        v.setRevisionNote(note);
        v.setCreatedBy(UserPrincipal.current().userId());
        v.setDiscountPct(latest.getDiscountPct()); v.setTaxPct(latest.getTaxPct()); v.setShippingCharge(latest.getShippingCharge());
        v.setToolingCharge(latest.getToolingCharge()); v.setPackagingCharge(latest.getPackagingCharge());
        v.setValidUntil(latest.getValidUntil()); v.setPaymentTermsDays(latest.getPaymentTermsDays()); v.setDeliveryDays(latest.getDeliveryDays());
        v.setDeliveryLocation(latest.getDeliveryLocation()); v.setIncoterms(latest.getIncoterms()); v.setFreightResponsibility(latest.getFreightResponsibility());
        v.setPackagingInstructions(latest.getPackagingInstructions()); v.setTermsText(latest.getTermsText());
        List<QuotationLine> copied = new ArrayList<>();
        for (QuotationLine l : lines.findByQuotationVersionIdOrderBySortOrderAsc(latest.getId())) {
            QuotationLine c = copyLine(l);
            c.setQuotationVersionId(null);
            copied.add(c);
        }
        versions.save(v);
        for (QuotationLine c : copied) { c.setQuotationVersionId(v.getId()); lines.save(c); }
        recompute(v, copied);
        q.setCurrentVersion(newVersion);
        q.setStatus("REVISED");
        audit.log("QUOTATION_REVISED", "Quotation", q.getId(), q.getNumber(), null, null);
        return v;
    }

    // ───────────────────────── Lifecycle ─────────────────────────

    @Transactional
    public QuotationVersion submit(UUID quotationId) {
        Quotation q = require(quotationId);
        QuotationVersion v = current(q);
        if (!"DRAFT".equals(v.getStatus())) throw ApiException.conflict("INVALID_STATUS", "Only draft quotations can be submitted.");
        if (lines.findByQuotationVersionIdOrderBySortOrderAsc(v.getId()).isEmpty()) throw ApiException.badRequest("Add at least one line item before submitting.");
        boolean routed = approvals.startFlow("QUOTATION", q.getId(), q.getNumber(), v.getTotal(),
                Map.of("marginPct", v.marginPct(), "total", v.getTotal())).isPresent();
        if (routed) {
            v.setStatus("PENDING_APPROVAL");
            q.setStatus("PENDING_APPROVAL");
        } else {
            // No approval policy applies to this quotation: it is approved by configuration.
            v.setStatus("APPROVED");
            v.setApprovedAt(Instant.now());
            q.setStatus("APPROVED");
        }
        audit.log("QUOTATION_SUBMITTED", "Quotation", q.getId(), q.getNumber(), null, null);
        return v;
    }

    @EventListener
    @Transactional
    public void onApproval(ApprovalCompletedEvent e) {
        if (!"QUOTATION".equals(e.entityType())) return;
        quotations.findById(e.entityId()).ifPresent(q -> {
            QuotationVersion v = current(q);
            if (!"PENDING_APPROVAL".equals(v.getStatus())) return;
            if (e.approved()) {
                v.setStatus("APPROVED");
                v.setApprovedAt(Instant.now());
                v.setApprovedBy(UserPrincipal.currentOrNull() == null ? null : UserPrincipal.current().userId());
                q.setStatus("APPROVED");
            } else {
                v.setStatus("DRAFT");
                v.setRevisionNote("Rejected by approver: " + (e.comment() == null ? "no reason given" : e.comment()));
                q.setStatus("DRAFT");
            }
        });
    }

    @Transactional
    public QuotationVersion send(UUID quotationId) {
        Quotation q = require(quotationId);
        QuotationVersion v = current(q);
        if (!"APPROVED".equals(v.getStatus())) throw ApiException.conflict("NOT_APPROVED", "Quotation must be approved before sending.");
        v.setStatus("SENT");
        v.setSentAt(Instant.now());
        q.setStatus("SENT");
        audit.log("QUOTATION_SENT", "Quotation", q.getId(), q.getNumber(), null, null);
        return v;
    }

    @Transactional
    public QuotationVersion decide(UUID quotationId, boolean accepted) {
        Quotation q = require(quotationId);
        QuotationVersion v = current(q);
        if (!"SENT".equals(v.getStatus()) && !"APPROVED".equals(v.getStatus())) throw ApiException.conflict("NOT_SENT", "Quotation must be sent to the customer first.");
        v.setStatus(accepted ? "CUSTOMER_ACCEPTED" : "CUSTOMER_REJECTED");
        v.setDecidedAt(Instant.now());
        q.setStatus(v.getStatus());
        audit.log(accepted ? "QUOTATION_ACCEPTED" : "QUOTATION_REJECTED", "Quotation", q.getId(), q.getNumber(), null, null);
        return v;
    }

    @Transactional
    public void cancel(UUID quotationId) {
        Quotation q = require(quotationId);
        QuotationVersion v = current(q);
        v.setStatus("CANCELLED");
        q.setStatus("CANCELLED");
        approvals.flowsFor("QUOTATION", q.getId()).stream().filter(f -> "PENDING".equals(f.getStatus())).forEach(f -> approvals.cancelFlow(f.getId(), "Quotation cancelled"));
    }

    /** Marks quotations past their validity date as expired (also evaluated lazily during verification). */
    @Scheduled(cron = "0 30 0 * * *")
    @Transactional
    public void expireOverdue() {
        LocalDate today = LocalDate.now();
        for (Quotation q : quotations.findAll()) {
            QuotationVersion v = versions.findTopByQuotationIdOrderByVersionDesc(q.getId()).orElse(null);
            if (v != null && v.getValidUntil() != null && v.getValidUntil().isBefore(today)
                    && ("SENT".equals(v.getStatus()) || "APPROVED".equals(v.getStatus()))) {
                v.setStatus("EXPIRED");
                q.setStatus("EXPIRED");
            }
        }
    }

    public boolean isExpired(QuotationVersion v) {
        return v.getValidUntil() != null && v.getValidUntil().isBefore(LocalDate.now());
    }

    @Transactional(readOnly = true)
    public Detail detail(UUID quotationId) {
        Quotation q = require(quotationId);
        List<QuotationVersion> vs = versions.findByQuotationIdOrderByVersionDesc(q.getId());
        QuotationVersion current = vs.get(0);
        List<Map<String, Object>> history = approvals.flowsFor("QUOTATION", q.getId()).stream().map(f -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("flowId", f.getId()); m.put("status", f.getStatus()); m.put("createdAt", f.getCreatedAt()); m.put("completedAt", f.getCompletedAt());
            return m;
        }).toList();
        return new Detail(q, customers.findById(q.getCustomerId()).orElse(null), vs, current, lines.findByQuotationVersionIdOrderBySortOrderAsc(current.getId()), history);
    }

    @Transactional(readOnly = true)
    public Detail versionDetail(UUID quotationId, int version) {
        Quotation q = require(quotationId);
        QuotationVersion v = versions.findByQuotationIdAndVersion(q.getId(), version).orElseThrow(() -> ApiException.notFound("Quotation version"));
        return new Detail(q, customers.findById(q.getCustomerId()).orElse(null), versions.findByQuotationIdOrderByVersionDesc(q.getId()), v,
                lines.findByQuotationVersionIdOrderBySortOrderAsc(v.getId()), List.of());
    }

    /** Professional PDF quotation (customer-facing). */
    @Transactional(readOnly = true)
    public byte[] exportPdf(UUID quotationId, String organizationName) {
        Detail d = detail(quotationId);
        return pdf.quotation(organizationName, d);
    }

    // ───────────────────────── Internals ─────────────────────────

    private void applyVersion(QuotationVersion v, VersionInput input) {
        v.setDiscountPct(FinancialCalculator.nz(input.discountPct()));
        v.setTaxPct(FinancialCalculator.nz(input.taxPct()));
        v.setShippingCharge(FinancialCalculator.money(input.shippingCharge()));
        v.setToolingCharge(FinancialCalculator.money(input.toolingCharge()));
        v.setPackagingCharge(FinancialCalculator.money(input.packagingCharge()));
        v.setValidUntil(input.validUntil());
        v.setPaymentTermsDays(input.paymentTermsDays());
        v.setDeliveryDays(input.deliveryDays());
        v.setDeliveryLocation(input.deliveryLocation());
        v.setIncoterms(input.incoterms());
        v.setFreightResponsibility(input.freightResponsibility() == null ? "SELLER" : input.freightResponsibility());
        v.setPackagingInstructions(input.packagingInstructions());
        v.setTermsText(input.termsText());
        if (input.revisionNote() != null) v.setRevisionNote(input.revisionNote());
        List<QuotationLine> saved = new ArrayList<>();
        int i = 0;
        for (LineInput in : input.lines() == null ? List.<LineInput>of() : input.lines()) {
            QuotationLine l = new QuotationLine();
            l.setQuotationVersionId(v.getId());
            l.setSortOrder(i++);
            l.setProductId(in.productId());
            String description = in.description();
            BigDecimal unitCost = in.unitCost();
            String pn = in.partNumber(), cpn = in.customerPartNumber();
            if (in.productId() != null) {
                Product p = products.findById(in.productId()).orElseThrow(() -> ApiException.notFound("Product"));
                if (description == null || description.isBlank()) description = p.getName();
                if (pn == null || pn.isBlank()) pn = p.getCode();
                if (in.unitCost() == null) unitCost = productUnitCost(p);
            }
            if (description == null || description.isBlank()) throw ApiException.badRequest("Line " + i + ": description is required.");
            if (in.quantity() == null || in.quantity().signum() <= 0) throw ApiException.badRequest("Line " + i + ": quantity must be positive.");
            if (in.unitPrice() == null || in.unitPrice().signum() < 0) throw ApiException.badRequest("Line " + i + ": unit price is required.");
            l.setDescription(description.trim());
            l.setPartNumber(pn);
            l.setCustomerPartNumber(cpn);
            l.setMaterialGrade(in.materialGrade());
            l.setDrawingNumber(in.drawingNumber());
            l.setDrawingRevision(in.drawingRevision());
            l.setTolerances(in.tolerances());
            l.setFinish(in.finish());
            l.setProcessNotes(in.processNotes());
            l.setQuantity(FinancialCalculator.qty(in.quantity()));
            l.setUnit(in.unit() == null ? "PCS" : in.unit());
            l.setUnitPrice(in.unitPrice());
            l.setDiscountPct(FinancialCalculator.nz(in.discountPct()));
            l.setUnitCost(FinancialCalculator.nz(unitCost));
            saved.add(l);
        }
        recompute(v, saved);
        for (QuotationLine l : saved) lines.save(l);
    }

    public static BigDecimal productUnitCost(Product p) {
        return new FinancialCalculator.CostBreakdown(p.getStandardCost(), p.getLabourCost(), p.getMachineCost(), p.getToolingCost(), p.getSubcontractCost(), p.getPackagingCost(), BigDecimal.ZERO, p.getOverheadPct()).total();
    }

    private void recompute(QuotationVersion v, List<QuotationLine> ls) {
        BigDecimal subtotal = BigDecimal.ZERO, cost = BigDecimal.ZERO;
        for (QuotationLine l : ls) {
            l.setLineTotal(FinancialCalculator.lineRevenue(l.getQuantity(), l.getUnitPrice(), l.getDiscountPct()));
            l.setEstimatedCost(FinancialCalculator.expectedCost(new FinancialCalculator.CostBreakdown(l.getUnitCost(), BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO), l.getQuantity()));
            subtotal = subtotal.add(l.getLineTotal());
            cost = cost.add(l.getEstimatedCost());
        }
        v.setSubtotal(FinancialCalculator.money(subtotal));
        BigDecimal disc = subtotal.multiply(v.getDiscountPct().divide(FinancialCalculator.HUNDRED, java.math.MathContext.DECIMAL128));
        v.setDiscountAmount(FinancialCalculator.money(disc));
        BigDecimal taxable = subtotal.subtract(v.getDiscountAmount()).add(v.getShippingCharge()).add(v.getToolingCharge()).add(v.getPackagingCharge());
        v.setTaxAmount(FinancialCalculator.money(taxable.multiply(v.getTaxPct().divide(FinancialCalculator.HUNDRED, java.math.MathContext.DECIMAL128))));
        v.setTotal(FinancialCalculator.money(taxable.add(v.getTaxAmount())));
        v.setEstimatedCost(FinancialCalculator.money(cost.add(v.getToolingCharge()).add(v.getPackagingCharge()).add(v.getShippingCharge())));
    }

    private QuotationLine copyLine(QuotationLine l) {
        QuotationLine c = new QuotationLine();
        c.setProductId(l.getProductId()); c.setSortOrder(l.getSortOrder()); c.setDescription(l.getDescription()); c.setPartNumber(l.getPartNumber());
        c.setCustomerPartNumber(l.getCustomerPartNumber()); c.setMaterialGrade(l.getMaterialGrade()); c.setDrawingNumber(l.getDrawingNumber());
        c.setDrawingRevision(l.getDrawingRevision()); c.setTolerances(l.getTolerances()); c.setFinish(l.getFinish()); c.setProcessNotes(l.getProcessNotes());
        c.setQuantity(l.getQuantity()); c.setUnit(l.getUnit()); c.setUnitPrice(l.getUnitPrice()); c.setDiscountPct(l.getDiscountPct());
        c.setUnitCost(l.getUnitCost()); c.setLineTotal(l.getLineTotal()); c.setEstimatedCost(l.getEstimatedCost());
        return c;
    }

    private QuotationVersion current(Quotation q) {
        return versions.findTopByQuotationIdOrderByVersionDesc(q.getId()).orElseThrow(() -> ApiException.notFound("Quotation version"));
    }

    private Quotation require(UUID id) {
        Quotation q = quotations.findById(id).orElseThrow(() -> ApiException.notFound("Quotation"));
        return q;
    }
}
