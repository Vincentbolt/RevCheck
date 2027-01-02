package com.revcheck.orders;

import com.revcheck.approvals.ApprovalCompletedEvent;
import com.revcheck.approvals.ApprovalService;
import com.revcheck.common.exception.ApiException;
import com.revcheck.common.service.SequenceService;
import com.revcheck.customer.CustomerRepository;
import com.revcheck.customer.entity.Customer;
import com.revcheck.customer.entity.PricingAgreement;
import com.revcheck.customer.PricingAgreementRepository;
import com.revcheck.financial.FinancialCalculator;
import com.revcheck.intelligence.ExtractedDocument;
import com.revcheck.organization.AuditService;
import com.revcheck.orders.entity.*;
import com.revcheck.product.ProductCustomerMappingRepository;
import com.revcheck.product.ProductRepository;
import com.revcheck.product.entity.Product;
import com.revcheck.product.entity.ProductCustomerMapping;
import com.revcheck.quotation.QuotationRepository;
import com.revcheck.quotation.entity.Quotation;
import com.revcheck.security.UserPrincipal;
import com.revcheck.subscription.UsageService;
import com.revcheck.quotation.AgreedQuote;
import com.revcheck.verification.VerificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;

@Service
@RequiredArgsConstructor
public class PurchaseOrderService {
    private final PurchaseOrderRepository orders;
    private final PurchaseOrderLineRepository lines;
    private final OrderLineCostRepository costs;
    private final SalesOrderRepository salesOrders;
    private final CustomerRepository customers;
    private final ProductRepository products;
    private final ProductCustomerMappingRepository mappings;
    private final PricingAgreementRepository agreements;
    private final QuotationRepository quotations;
    private final AgreedQuote agreed;
    private final ApprovalService approvals;
    private final UsageService usage;
    private final SequenceService sequences;
    private final AuditService audit;
    private final VerificationService verification;

    public record LineInput(UUID productId, String description, String partNumber, String customerPartNumber, String materialGrade, String drawingNumber,
                            String drawingRevision, String tolerances, String finish, BigDecimal quantity, String unit, BigDecimal unitPrice, BigDecimal discountPct,
                            BigDecimal materialCost, BigDecimal labourCost, BigDecimal machineCost, BigDecimal toolingCost, BigDecimal subcontractCost,
                            BigDecimal packagingCost, BigDecimal logisticsCost, BigDecimal overheadCost) {}
    public record OrderInput(UUID customerId, String number, String revisionLabel, String currency, LocalDate orderDate, Integer paymentTermsDays,
                             LocalDate deliveryDate, Integer deliveryDays, String deliveryLocation, String incoterms, String freightResponsibility,
                             String packagingInstructions, Boolean requiresPartialShipment, String notes, BigDecimal discountPct, BigDecimal taxPct,
                             UUID quotationId, List<LineInput> lines) {}
    public record Detail(PurchaseOrder order, Customer customer, List<PurchaseOrderLine> lines, Map<UUID, OrderLineCost> costs, Quotation quotation,
                         List<Map<String, Object>> approvals, long discrepancyCount, String riskLevel, Map<String, Object> profitability) {}

    // ───────────────────────── Create ─────────────────────────

    @Transactional
    public PurchaseOrder create(OrderInput input) { return create(input, null); }

    @Transactional
    public PurchaseOrder create(OrderInput input, Integer version) {
        UUID org = UserPrincipal.current().organizationId();
        Customer customer = customers.findById(input.customerId()).orElseThrow(() -> ApiException.notFound("Customer"));
        String number = input.number() == null || input.number().isBlank() ? sequences.next(org, "PO") : input.number().trim();
        String label = input.revisionLabel() == null || input.revisionLabel().isBlank() ? "ORIGINAL" : input.revisionLabel().trim().toUpperCase();
        if ("ORIGINAL".equals(label)) {
            orders.findByOrganizationIdAndCustomerIdAndNumberIgnoreCaseAndRevisionLabel(org, customer.getId(), number, label)
                    .ifPresent(existing -> { throw ApiException.conflict("DUPLICATE_ORDER", "Purchase order " + number + " from this customer already exists (" + existing.getStatus() + ")."); });
        }
        usage.consumeOrder(org); // plan limit (throws PAYMENT_REQUIRED when exceeded)
        PurchaseOrder po = new PurchaseOrder();
        po.setCustomerId(customer.getId());
        po.setNumber(number);
        po.setRevisionLabel(label);
        po.setCurrency(input.currency() == null ? customer.getCurrency() : input.currency().toUpperCase());
        po.setCreatedBy(UserPrincipal.current().userId());
        applyHeader(po, input);
        if (input.quotationId() != null) agreed.link(po, input.quotationId(), version);
        orders.save(po);
        List<PurchaseOrderLine> saved = persistLines(po, input.lines());
        recompute(po, saved);
        audit.log("PURCHASE_ORDER_CREATED", "PurchaseOrder", po.getId(), customer.getName() + " " + number, null, null);
        return po;
    }

    /** Builds a purchase order from an extracted document. Products are matched deterministically by part/customer-part numbers; unmatched lines stay unlinked for review. */
    @Transactional
    public PurchaseOrder createFromExtraction(UUID customerId, ExtractedDocument ex, UUID sourceDocumentId, String notes) {
        UUID org = UserPrincipal.current().organizationId();
        Customer customer = customers.findById(customerId).orElseThrow(() -> ApiException.notFound("Customer"));
        String number = ex.documentNumber() == null || ex.documentNumber().isBlank() ? sequences.next(org, "PO") : ex.documentNumber().trim();
        String label = ex.revisionLabel() == null || ex.revisionLabel().isBlank() ? "ORIGINAL" : ex.revisionLabel().trim().toUpperCase();
        if (orders.findByOrganizationIdAndCustomerIdAndNumberIgnoreCaseAndRevisionLabel(org,customerId,number,label).isPresent())
            throw ApiException.conflict("DUPLICATE_ORDER","This order and revision already exist.");
        PurchaseOrder parent = null;
        if ("REVISED_PURCHASE_ORDER".equals(ex.category()) && "ORIGINAL".equals(label))
            throw ApiException.badRequest("Confirm the revision number before creating a revised order.");
        if (!"ORIGINAL".equals(label)) {
            parent = orders.findByOrganizationIdAndCustomerIdAndNumberIgnoreCaseAndRevisionLabel(org, customerId, number, "ORIGINAL")
                .orElseThrow(() -> ApiException.badRequest("Review the original purchase order before adding this revision."));
        }
        usage.consumeOrder(org);
        PurchaseOrder po = new PurchaseOrder();
        po.setCustomerId(customer.getId());
        po.setNumber(number);
        po.setRevisionLabel(label);
        po.setParentOrderId(parent == null ? null : parent.getId());
        po.setCurrency(ex.currency() == null ? customer.getCurrency() : ex.currency().toUpperCase());
        po.setOrderDate(ex.orderDate());
        po.setPaymentTermsDays(ex.paymentTermsDays());
        po.setDeliveryDate(ex.deliveryDate());
        po.setDeliveryDays(ex.deliveryDays());
        po.setDeliveryLocation(ex.deliveryLocation());
        po.setIncoterms(ex.incoterms());
        po.setFreightResponsibility(ex.freightResponsibility());
        po.setPackagingInstructions(ex.packagingInstructions());
        po.setNotes(notes != null ? notes : ex.notes());
        po.setDiscountPct(FinancialCalculator.nz(ex.discountPct()));
        po.setTaxPct(FinancialCalculator.nz(ex.taxPct()));
        po.setSourceDocumentId(sourceDocumentId);
        po.setCreatedBy(UserPrincipal.current().userId());
        if (parent != null && parent.getAgreedVersion() != null) agreed.link(po, parent.getQuotationId(), parent.getAgreedVersion());
        orders.save(po);

        List<ExtractedDocument.Line> exLines = ex.lines() == null ? List.of() : ex.lines();
        int i = 0;
        List<PurchaseOrderLine> saved = new ArrayList<>();
        for (ExtractedDocument.Line l : exLines) {
            PurchaseOrderLine pl = new PurchaseOrderLine();
            pl.setPurchaseOrderId(po.getId());
            pl.setSortOrder(i++);
            pl.setDescription(l.description() == null ? "Line " + i : l.description());
            pl.setPartNumber(l.partNumber());
            pl.setCustomerPartNumber(l.customerPartNumber());
            pl.setMaterialGrade(l.materialGrade());
            pl.setDrawingNumber(l.drawingNumber());
            pl.setDrawingRevision(l.drawingRevision());
            pl.setFinish(l.finish());
            pl.setTolerances(l.tolerances());
            pl.setQuantity(l.quantity() == null ? BigDecimal.ZERO : FinancialCalculator.qty(l.quantity()));
            pl.setUnit(l.unit() == null ? "PCS" : l.unit());
            pl.setUnitPrice(l.unitPrice() == null ? BigDecimal.ZERO : l.unitPrice());
            pl.setDiscountPct(FinancialCalculator.nz(l.discountPct()));
            pl.setLineTotal(FinancialCalculator.lineRevenue(pl.getQuantity(), pl.getUnitPrice(), pl.getDiscountPct()));
            pl.setMatchConfidence(BigDecimal.valueOf(l.confidence() == null ? 0.5 : l.confidence()));
            resolveProduct(org, customer.getId(), pl);
            lines.save(pl);
            saved.add(pl);
            createStandardCost(org, pl);
        }
        recompute(po, saved);
        audit.log("PURCHASE_ORDER_CREATED_FROM_DOCUMENT", "PurchaseOrder", po.getId(), customer.getName() + " " + number, null, null);
        return po;
    }



    private void resolveProduct(UUID org, UUID customerId, PurchaseOrderLine pl) {
        Product p = null;
        if (pl.getCustomerPartNumber() != null && !pl.getCustomerPartNumber().isBlank()) {
            Optional<ProductCustomerMapping> m = mappings.findByCustomerIdAndCustomerPartNumberIgnoreCase(customerId, pl.getCustomerPartNumber());
            if (m.isPresent()) p = products.findById(m.get().getProductId()).orElse(null);
        }
        if (p == null && pl.getPartNumber() != null && !pl.getPartNumber().isBlank()) p = products.findByOrganizationIdAndCodeIgnoreCase(org, pl.getPartNumber()).orElse(null);
        if (p != null) {
            pl.setProductId(p.getId());
            if (pl.getPartNumber() == null) pl.setPartNumber(p.getCode());
            if (pl.getMaterialGrade() == null) pl.setMaterialGrade(materialGradeOf(p));
            if (pl.getDrawingNumber() == null) pl.setDrawingNumber(p.getDrawingNumber());
            if (pl.getDrawingRevision() == null) pl.setDrawingRevision(p.getDrawingRevision());
        }
    }

    public static String materialGradeOf(Product p) {
        if (p.getSpecification() != null && p.getSpecification().startsWith("Material:")) return p.getSpecification().substring(9).trim();
        return null;
    }

    /** Creates a revised purchase order (new record linked to the original) so the original is preserved for comparison. */
    @Transactional
    public PurchaseOrder revise(UUID originalId, OrderInput input) {
        PurchaseOrder original = require(originalId);
        String label = input.revisionLabel() == null || input.revisionLabel().isBlank() ? nextRevisionLabel(original) : input.revisionLabel().trim().toUpperCase();
        OrderInput revised = new OrderInput(original.getCustomerId(), original.getNumber(), label, input.currency() == null ? original.getCurrency() : input.currency(),
                input.orderDate() == null ? original.getOrderDate() : input.orderDate(), input.paymentTermsDays(), input.deliveryDate(), input.deliveryDays(),
                input.deliveryLocation(), input.incoterms(), input.freightResponsibility(), input.packagingInstructions(), input.requiresPartialShipment(),
                input.notes(), input.discountPct() == null ? original.getDiscountPct() : input.discountPct(), input.taxPct() == null ? original.getTaxPct() : input.taxPct(),
                original.getAgreedVersion() == null ? null : original.getQuotationId(), input.lines());
        PurchaseOrder rev = create(revised, original.getAgreedVersion());
        rev.setParentOrderId(original.getId());
        orders.save(rev);
        return rev;
    }

    public String nextRevisionLabel(PurchaseOrder original) {
        long n = orders.findByOrganizationIdAndCustomerIdOrderByReceivedAtDesc(original.getOrganizationId(), original.getCustomerId()).stream()
                .filter(o -> o.getNumber().equalsIgnoreCase(original.getNumber()) && !"ORIGINAL".equals(o.getRevisionLabel())).count();
        return "R" + (n + 1);
    }

    // ───────────────────────── Updates ─────────────────────────

    @Transactional
    public PurchaseOrder updateHeader(UUID id, OrderInput input) {
        PurchaseOrder po = require(id);
        if (!"RECEIVED".equals(po.getStatus()) && !"VERIFIED".equals(po.getStatus())) throw ApiException.conflict("INVALID_STATUS", "Orders in " + po.getStatus() + " status cannot be edited.");
        applyHeader(po, input);
        po.setVerificationStatus("PENDING");
        po.setStatus("RECEIVED");
        if (input.lines() != null && !input.lines().isEmpty()) {
            List<PurchaseOrderLine> old = lines.findByPurchaseOrderIdOrderBySortOrderAsc(id);
            costs.deleteByPurchaseOrderLineIdIn(old.stream().map(PurchaseOrderLine::getId).toList());
            lines.deleteByPurchaseOrderId(id);
            lines.flush();
            recompute(po, persistLines(po, input.lines()));
        }
        orders.save(po);
        audit.log("PURCHASE_ORDER_UPDATED", "PurchaseOrder", po.getId(), po.getNumber(), null, null);
        return po;
    }

    @Transactional
    public PurchaseOrderLine updateLine(UUID orderId, UUID lineId, LineInput input) {
        PurchaseOrder po = require(orderId);
        PurchaseOrderLine l = lines.findById(lineId).orElseThrow(() -> ApiException.notFound("Order line"));
        if (!l.getPurchaseOrderId().equals(orderId)) throw ApiException.notFound("Order line");
        if (!Set.of("RECEIVED", "VERIFIED").contains(po.getStatus()))
            throw ApiException.badRequest("Only orders under review can be edited.");
        po.setVerificationStatus("PENDING");
        po.setStatus("RECEIVED");
        applyLine(l, input);
        lines.save(l);
        l.setCorrected(true);
        if (input.materialCost() != null || input.labourCost() != null) {
            OrderLineCost c = costs.findByPurchaseOrderLineId(lineId).orElseGet(OrderLineCost::new);
            c.setPurchaseOrderLineId(lineId);
            c.setOrganizationId(po.getOrganizationId());
            c.setMaterialCost(FinancialCalculator.nz(input.materialCost())); c.setLabourCost(FinancialCalculator.nz(input.labourCost()));
            c.setMachineCost(FinancialCalculator.nz(input.machineCost())); c.setToolingCost(FinancialCalculator.nz(input.toolingCost()));
            c.setSubcontractCost(FinancialCalculator.nz(input.subcontractCost())); c.setPackagingCost(FinancialCalculator.nz(input.packagingCost()));
            c.setLogisticsCost(FinancialCalculator.nz(input.logisticsCost())); c.setOverheadCost(FinancialCalculator.nz(input.overheadCost()));
            c.setSource("MANUAL");
            costs.save(c);
        }
        recompute(po, lines.findByPurchaseOrderIdOrderBySortOrderAsc(orderId));
        return l;
    }

    @Transactional
    public PurchaseOrder updateProduction(UUID id, String status, BigDecimal progressPct) {
        PurchaseOrder po = require(id);
        if (!Set.of("APPROVED", "IN_PRODUCTION").contains(po.getStatus()))
            throw ApiException.conflict("NOT_APPROVED", "Approve this order before updating production.");
        if (status == null && progressPct == null) throw ApiException.badRequest("Provide a production update.");
        if (progressPct != null && (progressPct.signum() < 0 || progressPct.compareTo(BigDecimal.valueOf(100)) > 0))
            throw ApiException.badRequest("Production progress must be between 0 and 100.");
        if (status != null) {
            if (!Set.of("NOT_STARTED", "IN_PROGRESS", "COMPLETED", "PAUSED").contains(status)) throw ApiException.badRequest("Unknown production status.");
            if ("IN_PROGRESS".equals(status) && po.getProductionStartedAt() == null) po.setProductionStartedAt(Instant.now());
            po.setProductionStatus(status);
        }
        if ("COMPLETED".equals(po.getProductionStatus())) po.setProductionProgressPct(BigDecimal.valueOf(100));
        else if ("NOT_STARTED".equals(po.getProductionStatus())) po.setProductionProgressPct(BigDecimal.ZERO);
        else if (progressPct != null) po.setProductionProgressPct(progressPct);
        orders.save(po);
        audit.log("PRODUCTION_STATUS_UPDATED", "PurchaseOrder", po.getId(), po.getNumber(), null, null);
        return po;
    }

    @Transactional
    public PurchaseOrder linkQuotation(UUID id, UUID quotationId, Integer version) {
        PurchaseOrder po = require(id);
        if (!Set.of("RECEIVED","VERIFIED","UNDER_VERIFICATION").contains(po.getStatus()))
            throw ApiException.badRequest("Only orders under review can be relinked.");
        agreed.link(po, quotationId, version);
        if ("UNDER_VERIFICATION".equals(po.getStatus())) {
            approvals.flowsFor("ORDER", id).stream().filter(flow -> "PENDING".equals(flow.getStatus()))
                    .forEach(flow -> approvals.cancelFlow(flow.getId(), "Quotation version changed"));
        }
        po.setStatus("RECEIVED");
        audit.log("QUOTATION_LINKED", "PurchaseOrder", id, po.getNumber() + " / " + quotationId + " v" + po.getAgreedVersion(), null, null);
        po.setVerificationStatus("PENDING");
        orders.save(po);
        return po;
    }

    @Transactional
    public PurchaseOrder submitForApproval(UUID id) {
        PurchaseOrder po = require(id);
        agreed.pinned(po);
        if (!"VERIFIED".equals(po.getVerificationStatus())) throw ApiException.conflict("NOT_VERIFIED", "Run verification before submitting the order for approval.");
        var attrs = new HashMap<String, Object>();
        attrs.put("riskLevel", po.getRiskLevel() == null ? "LOW" : po.getRiskLevel());
        attrs.put("criticalCount", verification.openCriticalCount(id));
        var snap = verification.latestSnapshot(id);
        snap.ifPresent(s -> attrs.put("marginPct", s.getMarginCurrentPct()));
        attrs.put("total", po.getTotal());
        boolean routed = approvals.startFlow("ORDER", po.getId(), customers.findById(po.getCustomerId()).map(com.revcheck.customer.entity.Customer::getName).orElse("Customer") + " · " + po.getNumber(), po.getTotal(), attrs).isPresent();
        if (routed) {
            po.setStatus("UNDER_VERIFICATION");
        } else {
            po.setStatus("APPROVED");
            if (salesOrders.findByPurchaseOrderId(po.getId()).isEmpty()) {
                SalesOrder so = new SalesOrder();
                so.setPurchaseOrderId(po.getId());
                so.setNumber(sequences.next(po.getOrganizationId(), "SO"));
                salesOrders.save(so);
            }
            audit.log("ORDER_APPROVED", "PurchaseOrder", po.getId(), po.getNumber(), null, null);
        }
        orders.save(po);
        audit.log("ORDER_SUBMITTED", "PurchaseOrder", po.getId(), po.getNumber(), null, null);
        return po;
    }

    @EventListener
    @Transactional
    public void onApproval(ApprovalCompletedEvent e) {
        if (!"ORDER".equals(e.entityType())) return;
        orders.findById(e.entityId()).ifPresent(po -> {
            if (!"UNDER_VERIFICATION".equals(po.getStatus())) return;
            if (e.approved()) {
                agreed.pinned(po);
                if (!"VERIFIED".equals(po.getVerificationStatus())) throw ApiException.badRequest("Verify this order again.");
                po.setStatus("APPROVED");
                if (salesOrders.findByPurchaseOrderId(po.getId()).isEmpty()) {
                    SalesOrder so = new SalesOrder();
                    so.setPurchaseOrderId(po.getId());
                    so.setNumber(sequences.next(po.getOrganizationId(), "SO"));
                    salesOrders.save(so);
                }
                audit.log("ORDER_APPROVED", "PurchaseOrder", po.getId(), po.getNumber(), null, null);
            } else {
                po.setStatus("REJECTED");
                po.setNotes((po.getNotes() == null ? "" : po.getNotes() + "\n") + "Rejected: " + (e.comment() == null ? "no reason given" : e.comment()));
                audit.log("ORDER_REJECTED", "PurchaseOrder", po.getId(), po.getNumber(), null, null);
            }
        });
    }

    @Transactional
    public void cancel(UUID id, String reason) {
        PurchaseOrder po = require(id);
        if ("COMPLETED".equals(po.getStatus())) throw ApiException.conflict("INVALID_STATUS", "Completed orders cannot be cancelled.");
        po.setStatus("CANCELLED");
        po.setNotes(reason);
        approvals.flowsFor("ORDER", id).stream().filter(f -> "PENDING".equals(f.getStatus())).forEach(f -> approvals.cancelFlow(f.getId(), "Order cancelled"));
        audit.log("ORDER_CANCELLED", "PurchaseOrder", po.getId(), po.getNumber(), null, null);
    }

    // ───────────────────────── Views ─────────────────────────

    @Transactional(readOnly = true)
    public Detail detail(UUID id) {
        PurchaseOrder po = require(id);
        Customer customer = customers.findById(po.getCustomerId()).orElse(null);
        List<PurchaseOrderLine> ls = lines.findByPurchaseOrderIdOrderBySortOrderAsc(id);
        Map<UUID, OrderLineCost> cm = new LinkedHashMap<>();
        for (OrderLineCost c : costs.findByPurchaseOrderLineIdIn(ls.stream().map(PurchaseOrderLine::getId).toList())) cm.put(c.getPurchaseOrderLineId(), c);
        Quotation q = po.getQuotationId() == null ? null : quotations.findById(po.getQuotationId()).orElse(null);
        List<Map<String, Object>> ap = approvals.flowsFor("ORDER", id).stream().map(f -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", f.getId()); m.put("status", f.getStatus()); m.put("currentStep", f.getCurrentStep()); m.put("createdAt", f.getCreatedAt()); m.put("completedAt", f.getCompletedAt());
            return m;
        }).toList();
        long disc = verification.openDiscrepancyCount(id);
        Map<String, Object> prof = verification.latestSnapshot(id).map(s -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("quotedRevenue", s.getQuotedRevenue()); m.put("revisedRevenue", s.getRevisedRevenue());
            m.put("expectedCostOriginal", s.getExpectedCostOriginal()); m.put("expectedCostCurrent", s.getExpectedCostCurrent());
            m.put("grossProfitOriginal", s.getGrossProfitOriginal()); m.put("grossProfitCurrent", s.getGrossProfitCurrent());
            m.put("marginOriginalPct", s.getMarginOriginalPct()); m.put("marginCurrentPct", s.getMarginCurrentPct()); m.put("marginDeteriorationPts", s.getMarginDeteriorationPts());
            m.put("recoverableCharges", s.getRecoverableCharges());
            return m;
        }).orElse(Map.of());
        return new Detail(po, customer, ls, cm, q, ap, disc, po.getRiskLevel(), prof);
    }

    // ───────────────────────── Internals ─────────────────────────

    private void applyHeader(PurchaseOrder po, OrderInput input) {
        po.setOrderDate(input.orderDate());
        po.setPaymentTermsDays(input.paymentTermsDays());
        po.setDeliveryDate(input.deliveryDate());
        po.setDeliveryDays(input.deliveryDays());
        po.setDeliveryLocation(input.deliveryLocation());
        po.setIncoterms(input.incoterms());
        po.setFreightResponsibility(input.freightResponsibility());
        po.setPackagingInstructions(input.packagingInstructions());
        po.setRequiresPartialShipment(Boolean.TRUE.equals(input.requiresPartialShipment()));
        po.setNotes(input.notes());
        po.setDiscountPct(FinancialCalculator.nz(input.discountPct()));
        po.setTaxPct(FinancialCalculator.nz(input.taxPct()));
    }

    private List<PurchaseOrderLine> persistLines(PurchaseOrder po, List<LineInput> input) {
        lines.findByPurchaseOrderIdOrderBySortOrderAsc(po.getId()).forEach(l -> costs.deleteByPurchaseOrderLineIdIn(List.of(l.getId())));
        lines.deleteByPurchaseOrderId(po.getId());
        lines.flush();
        List<PurchaseOrderLine> saved = new ArrayList<>();
        int i = 0;
        for (LineInput in : input == null ? List.<LineInput>of() : input) {
            PurchaseOrderLine l = new PurchaseOrderLine();
            l.setPurchaseOrderId(po.getId());
            l.setSortOrder(i++);
            applyLine(l, in);
            lines.save(l);
            saved.add(l);
            createStandardCost(po.getOrganizationId(), l);
        }
        return saved;
    }

    private void applyLine(PurchaseOrderLine l, LineInput in) {
        if (in.productId() != null) {
            Product p = products.findById(in.productId()).orElseThrow(() -> ApiException.notFound("Product"));
            l.setProductId(p.getId());
            if (in.partNumber() == null) l.setPartNumber(p.getCode());
            if (in.description() == null) l.setDescription(p.getName());
            if (in.materialGrade() == null) l.setMaterialGrade(materialGradeOf(p));
            if (in.drawingNumber() == null) l.setDrawingNumber(p.getDrawingNumber());
            if (in.drawingRevision() == null) l.setDrawingRevision(p.getDrawingRevision());
        }
        if (in.description() == null && l.getDescription() == null) throw ApiException.badRequest("Line description is required.");
        if (in.quantity() == null || in.quantity().signum() <= 0) throw ApiException.badRequest("Quantity must be positive.");
        if (in.unitPrice() == null || in.unitPrice().signum() < 0) throw ApiException.badRequest("Unit price is required.");
        l.setDescription(in.description() != null ? in.description() : l.getDescription());
        l.setPartNumber(in.partNumber() != null ? in.partNumber() : l.getPartNumber());
        l.setCustomerPartNumber(in.customerPartNumber());
        l.setMaterialGrade(in.materialGrade() != null ? in.materialGrade() : l.getMaterialGrade());
        l.setDrawingNumber(in.drawingNumber() != null ? in.drawingNumber() : l.getDrawingNumber());
        l.setDrawingRevision(in.drawingRevision() != null ? in.drawingRevision() : l.getDrawingRevision());
        l.setTolerances(in.tolerances());
        l.setFinish(in.finish());
        l.setQuantity(FinancialCalculator.qty(in.quantity()));
        l.setUnit(in.unit() == null ? "PCS" : in.unit());
        l.setUnitPrice(in.unitPrice());
        l.setDiscountPct(FinancialCalculator.nz(in.discountPct()));
        l.setLineTotal(FinancialCalculator.lineRevenue(l.getQuantity(), l.getUnitPrice(), l.getDiscountPct()));
    }

    private void createStandardCost(UUID org, PurchaseOrderLine l) {
        OrderLineCost c = new OrderLineCost();
        c.setOrganizationId(org);
        c.setPurchaseOrderLineId(l.getId());
        c.setSource("STANDARD");
        if (l.getProductId() != null) {
            products.findById(l.getProductId()).ifPresent(p -> c.apply(new FinancialCalculator.CostBreakdown(p.getStandardCost(), p.getLabourCost(), p.getMachineCost(), p.getToolingCost(), p.getSubcontractCost(), p.getPackagingCost(), BigDecimal.ZERO, p.getOverheadPct())));
        }
        costs.save(c);
    }

    private void recompute(PurchaseOrder po, List<PurchaseOrderLine> ls) {
        BigDecimal subtotal = BigDecimal.ZERO;
        for (PurchaseOrderLine l : ls) { l.setLineTotal(FinancialCalculator.lineRevenue(l.getQuantity(), l.getUnitPrice(), l.getDiscountPct())); subtotal = subtotal.add(l.getLineTotal()); }
        po.setSubtotal(FinancialCalculator.money(subtotal));
        BigDecimal disc = subtotal.multiply(po.getDiscountPct().divide(FinancialCalculator.HUNDRED, java.math.MathContext.DECIMAL128));
        BigDecimal taxable = subtotal.subtract(disc);
        po.setTotal(FinancialCalculator.money(taxable.add(taxable.multiply(po.getTaxPct().divide(FinancialCalculator.HUNDRED, java.math.MathContext.DECIMAL128)))));
        orders.save(po);
    }

    public PurchaseOrder require(UUID id) {
        return orders.findById(id).orElseThrow(() -> ApiException.notFound("Purchase order"));
    }

    /** Applicable agreed price for a product/customer/quantity (quantity breaks), or the customer's generic discount. */
    public Optional<BigDecimal> agreedPrice(UUID customerId, UUID productId, BigDecimal qty) {
        if (productId == null) return Optional.empty();
        List<BigDecimal[]> breaks = new ArrayList<>();
        for (PricingAgreement a : agreements.findByCustomerIdAndProductIdOrderByMinQtyAsc(customerId, productId)) {
            if (a.getMaxQty() == null || qty == null || a.getMaxQty().compareTo(qty) >= 0) breaks.add(new BigDecimal[]{a.getMinQty(), a.getPrice()});
        }
        return Optional.ofNullable(FinancialCalculator.applicableBreakPrice(breaks, qty));
    }
}
