package com.revcheck.changes;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.revcheck.approvals.ApprovalCompletedEvent;
import com.revcheck.approvals.ApprovalService;
import com.revcheck.authentication.OrganizationRepository;
import com.revcheck.common.exception.ApiException;
import com.revcheck.common.service.SequenceService;
import com.revcheck.financial.FinancialCalculator;
import com.revcheck.orders.PurchaseOrderRepository;
import com.revcheck.orders.entity.PurchaseOrder;
import com.revcheck.organization.AuditService;
import com.revcheck.organization.NotificationService;
import com.revcheck.security.Role;
import com.revcheck.security.UserPrincipal;
import com.revcheck.changes.entity.*;
import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;

/** Post-order change management: detect → cost → approve internally → customer decision → implement → invoice → paid. */
@Service
@RequiredArgsConstructor
public class ChangeRequestService {
    private final com.revcheck.integrations.WebhookDispatcher webhook;
    private static final Map<String, Set<String>> TRANSITIONS = Map.ofEntries(
            Map.entry("DETECTED", Set.of("UNDER_REVIEW", "COSTING_REQUIRED", "REJECTED", "COMMERCIALLY_WAIVED")),
            Map.entry("UNDER_REVIEW", Set.of("COSTING_REQUIRED", "PENDING_INTERNAL_APPROVAL", "REJECTED", "COMMERCIALLY_WAIVED")),
            Map.entry("COSTING_REQUIRED", Set.of("PENDING_INTERNAL_APPROVAL", "REJECTED", "COMMERCIALLY_WAIVED")),
            // Decisions, invoices and payments are recorded by their dedicated operations.
            Map.entry("APPROVED", Set.of("IMPLEMENTED")),
            Map.entry("PAID", Set.of("CLOSED")),
            Map.entry("REJECTED", Set.of("CLOSED")),
            Map.entry("COMMERCIALLY_WAIVED", Set.of("CLOSED")),
            Map.entry("CLOSED", Set.of()));

    private final ChangeRequestRepository requests;
    private final ChangeRequestItemRepository items;
    private final ChangeRequestHistoryRepository history;
    private final PurchaseOrderRepository orders;
    private final ApprovalService approvals;
    private final NotificationService notifications;
    private final SequenceService sequences;
    private final AuditService audit;
    private final OrganizationRepository organizations;
    private final ObjectMapper json;

    public record ItemInput(String category, String description, BigDecimal quantity, BigDecimal unitCost, BigDecimal chargePrice) {}
    public record CreateRequest(UUID purchaseOrderId, String title, String description, String source, UUID sourceDocumentId, List<ItemInput> items,
                                String affectedItems, Boolean requiresRevisedQuotation) {}
    public record Costing(List<ItemInput> items, BigDecimal proposedPrice, String customerMessage) {}
    public record Decision(Boolean approved, String response, String decision) {
        public Decision(boolean approved, String response) { this(approved, response, null); }
    }
    public record Detail(ChangeRequest request, List<ChangeRequestItem> items, List<ChangeRequestHistory> history, List<Map<String, Object>> approvals) {}

    @Transactional
    public ChangeRequest create(CreateRequest r) {
        PurchaseOrder po = orders.findById(r.purchaseOrderId()).orElseThrow(() -> ApiException.notFound("Purchase order"));
        ChangeRequest cr = new ChangeRequest();
        cr.setNumber(sequences.next(po.getOrganizationId(), "CR"));
        cr.setPurchaseOrderId(po.getId());
        cr.setCustomerId(po.getCustomerId());
        cr.setTitle(r.title() == null || r.title().isBlank() ? "Customer change request" : r.title().trim());
        cr.setDescription(r.description());
        cr.setSource(r.source() == null ? "MANUAL" : r.source().toUpperCase());
        cr.setSourceDocumentId(r.sourceDocumentId());
        cr.setProductionStatusAtRequest(po.getProductionStatus());
        cr.setProductionProgressAtRequest(po.getProductionProgressPct());
        cr.setRequiresRevisedQuotation(r.requiresRevisedQuotation() == null || r.requiresRevisedQuotation());
        cr.setAffectedItems(r.affectedItems());
        cr.setCurrency(po.getCurrency());
        cr.setCreatedBy(UserPrincipal.current().userId());
        requests.save(cr);
        if (r.items() != null && !r.items().isEmpty()) applyItems(cr, r.items());
        record(cr, null, cr.getStatus(), "Change request detected" + ("IN_PROGRESS".equals(po.getProductionStatus()) ? " (production already " + po.getProductionProgressPct() + "% complete)" : ""));
        audit.log("CHANGE_REQUEST_CREATED", "ChangeRequest", cr.getId(), cr.getNumber(), null, null);
        notifications.pushRoles(po.getOrganizationId(), NotificationService.roles(Role.SALES_MANAGER, Role.ESTIMATION_ENGINEER), "CHANGE_REQUESTED",
                "New change request " + cr.getNumber(), cr.getTitle() + " on order " + po.getNumber(), "/change-requests/" + cr.getId());
        return cr;
    }

    @Transactional
    public ChangeRequest transition(UUID id, String to, String note) {
        ChangeRequest cr = require(id);
        Set<String> allowed = TRANSITIONS.getOrDefault(cr.getStatus(), Set.of());
        if (to == null || to.isBlank()) throw ApiException.badRequest("Choose a status.");
        if (!allowed.contains(to)) throw ApiException.conflict("INVALID_TRANSITION", "A change request cannot move from " + human(cr.getStatus()) + " to " + human(to) + ".");
        String from = cr.getStatus();
        cr.setStatus(to);
        record(cr, from, to, note);
        audit.log("CHANGE_REQUEST_" + to, "ChangeRequest", cr.getId(), cr.getNumber(), null, null);
        PurchaseOrder po = orders.findById(cr.getPurchaseOrderId()).orElse(null);
        switch (to) {
            case "PENDING_INTERNAL_APPROVAL" -> {
                Map<String, Object> attrs = new HashMap<>();
                attrs.put("additionalCost", cr.getAdditionalCost());
                attrs.put("proposedPrice", cr.getProposedPrice());
                attrs.put("marginPct", marginPct(cr));
                approvals.startFlow("CHANGE_REQUEST", cr.getId(), cr.getNumber() + " · " + cr.getTitle(), cr.getAdditionalCost(), attrs)
                        .ifPresentOrElse(f -> {}, () -> { cr.setStatus("CUSTOMER_APPROVAL_PENDING"); record(cr, "PENDING_INTERNAL_APPROVAL", "CUSTOMER_APPROVAL_PENDING", "No approval policy matched; routed to customer directly"); });
            }
            case "IMPLEMENTED" -> cr.setImplementedAt(Instant.now());
            default -> {}
        }
        if (po != null) po.setVerificationStatus("PENDING");
        return cr;
    }

    @EventListener
    @Transactional
    public void onApproval(ApprovalCompletedEvent e) {
        if (!"CHANGE_REQUEST".equals(e.entityType())) return;
        requests.findById(e.entityId()).ifPresent(cr -> {
            if (!"PENDING_INTERNAL_APPROVAL".equals(cr.getStatus())) return;
            if (e.approved()) {
                cr.setStatus("CUSTOMER_APPROVAL_PENDING");
                record(cr, "PENDING_INTERNAL_APPROVAL", "CUSTOMER_APPROVAL_PENDING", "Internal approval granted: " + (e.comment() == null ? "no comment" : e.comment()));
            } else {
                cr.setStatus("REJECTED");
                record(cr, "PENDING_INTERNAL_APPROVAL", "REJECTED", "Rejected internally: " + (e.comment() == null ? "no reason given" : e.comment()));
            }
        });
    }

    /** Costing by estimation: item costs → additional cost → proposed price at the organization's default margin (or manual override). */
    @Transactional
    public ChangeRequest cost(UUID id, Costing c) {
        ChangeRequest cr = require(id);
        if (!Set.of("DETECTED", "UNDER_REVIEW", "COSTING_REQUIRED").contains(cr.getStatus())) throw ApiException.conflict("INVALID_TRANSITION", "Costing can only be entered while the request is not yet submitted for approval.");
        if (c.proposedPrice() != null && c.proposedPrice().signum() < 0) throw ApiException.badRequest("Price cannot be negative.");
        applyItems(cr, c.items() == null ? List.of() : c.items());
        BigDecimal target = organizations.findById(cr.getOrganizationId()).map(o -> o.getDefaultProfitMarginPct()).orElse(new BigDecimal("15"));
        BigDecimal proposed = c.proposedPrice() != null && c.proposedPrice().signum() > 0 ? FinancialCalculator.money(c.proposedPrice())
                : cr.getAdditionalCost().signum() == 0 ? BigDecimal.ZERO : FinancialCalculator.priceForMargin(cr.getAdditionalCost(), target);
        cr.setProposedPrice(proposed);
        cr.setCustomerMessage(c.customerMessage());
        cr.setStatus("COSTING_REQUIRED");
        record(cr, null, "COSTING_REQUIRED", "Costing recorded: additional cost " + cr.getAdditionalCost() + ", proposed price " + proposed);
        return cr;
    }

    /** Records the customer's decision. Approved changes keep an immutable snapshot of the approved commercial terms. */
    @Transactional
    public ChangeRequest customerDecision(UUID id, Decision d) {
        ChangeRequest cr = require(id);
        if (!"CUSTOMER_APPROVAL_PENDING".equals(cr.getStatus())) {
            throw ApiException.conflict("INVALID_TRANSITION", "Complete internal review before recording the customer decision.");
        }
        boolean waived = "COMMERCIALLY_WAIVED".equals(d.decision());
        if (d.approved() == null || (d.decision() != null &&
                !(d.approved() ? "APPROVED".equals(d.decision()) : waived || "REJECTED".equals(d.decision())))) {
            throw ApiException.badRequest("Choose a consistent customer decision.");
        }
        if (d.approved() && (d.response() == null || d.response().isBlank())) {
            throw ApiException.badRequest("Add the customer approval reference or response.");
        }
        cr.setCustomerResponse(d.response());
        cr.setCustomerRespondedAt(Instant.now());
        if (waived) {
            cr.setStatus("COMMERCIALLY_WAIVED");
            record(cr, "CUSTOMER_APPROVAL_PENDING", cr.getStatus(), d.response());
        } else if (d.approved()) {
            cr.setApprovedPrice(cr.getProposedPrice());
            webhook.publish(cr.getOrganizationId(), "CHANGE_APPROVED", cr.getPurchaseOrderId(), cr.getId());
            cr.setStatus("APPROVED");
            Map<String, Object> snap = new LinkedHashMap<>();
            snap.put("approvedPrice", cr.getApprovedPrice()); snap.put("additionalCost", cr.getAdditionalCost()); snap.put("currency", cr.getCurrency());
            snap.put("approvedAt", Instant.now().toString()); snap.put("response", d.response());
            record(cr, "CUSTOMER_APPROVAL_PENDING", "APPROVED", "Customer approved in writing", json.valueToTree(snap));
        } else {
            cr.setStatus("REJECTED");
            record(cr, "CUSTOMER_APPROVAL_PENDING", "REJECTED", "Customer rejected: " + (d.response() == null ? "no reason given" : d.response()));
        }
        audit.log(waived ? "CHANGE_COMMERCIALLY_WAIVED" : d.approved() ? "CHANGE_APPROVED_BY_CUSTOMER" : "CHANGE_REJECTED_BY_CUSTOMER", "ChangeRequest", cr.getId(), cr.getNumber(), null, null);
        return cr;
    }

    @Transactional
    public ChangeRequest markInvoiced(UUID id, UUID invoiceId) {
        ChangeRequest cr = require(id);
        if (!Set.of("APPROVED", "IMPLEMENTED").contains(cr.getStatus())) throw ApiException.conflict("INVALID_TRANSITION", "Only approved changes can be invoiced.");
        cr.setInvoiceId(invoiceId);
        cr.setStatus("INVOICED");
        record(cr, null, "INVOICED", "Linked to invoice");
        return cr;
    }

    @Transactional
    public ChangeRequest recordPayment(UUID id, boolean fullyPaid) {
        ChangeRequest cr = require(id);
        cr.setStatus(fullyPaid ? "PAID" : "PARTIALLY_PAID");
        record(cr, null, cr.getStatus(), fullyPaid ? "Fully paid" : "Partially paid");
        if (fullyPaid) notifications.pushRoles(cr.getOrganizationId(), NotificationService.roles(Role.FINANCE_MANAGER), "CHANGE_PAID", "Additional charge paid: " + cr.getNumber(), cr.getApprovedPrice() + " " + cr.getCurrency() + " recovered.", "/recovery");
        return cr;
    }

    @Transactional(readOnly = true)
    public Detail detail(UUID id) {
        ChangeRequest cr = require(id);
        List<Map<String, Object>> ap = approvals.flowsFor("CHANGE_REQUEST", id).stream().map(f -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", f.getId()); m.put("status", f.getStatus()); m.put("createdAt", f.getCreatedAt()); m.put("completedAt", f.getCompletedAt());
            return m;
        }).toList();
        return new Detail(cr, items.findByChangeRequestIdOrderBySortOrderAsc(id), history.findByChangeRequestIdOrderByCreatedAtAsc(id), ap);
    }

    private void applyItems(ChangeRequest cr, List<ItemInput> list) {
        items.deleteByChangeRequestId(cr.getId());
        BigDecimal total = BigDecimal.ZERO, charge = BigDecimal.ZERO;
        int i = 0;
        for (ItemInput in : list) {
            if (in.description() == null || in.description().isBlank()) throw ApiException.badRequest("Each change item needs a description.");
            if ((in.quantity() != null && in.quantity().signum() <= 0)
                    || (in.unitCost() != null && in.unitCost().signum() < 0)
                    || (in.chargePrice() != null && in.chargePrice().signum() < 0))
                throw ApiException.badRequest("Enter a positive quantity and non-negative costs and charges.");
            ChangeRequestItem it = new ChangeRequestItem();
            it.setChangeRequestId(cr.getId());
            it.setCategory(in.category() == null ? "OTHER" : in.category().toUpperCase());
            it.setDescription(in.description().trim());
            it.setQuantity(in.quantity() == null ? BigDecimal.ONE : in.quantity());
            it.setUnitCost(FinancialCalculator.nz(in.unitCost()));
            it.setTotalCost(FinancialCalculator.money(it.getUnitCost().multiply(it.getQuantity())));
            it.setChargePrice(in.chargePrice() != null ? FinancialCalculator.money(in.chargePrice()) : it.getTotalCost());
            it.setSortOrder(i++);
            items.save(it);
            total = total.add(it.getTotalCost());
            charge = charge.add(it.getChargePrice());
        }
        cr.setAdditionalCost(FinancialCalculator.money(total));
        if (cr.getProposedPrice().signum() == 0 && charge.signum() > 0 && charge.compareTo(total) > 0) cr.setProposedPrice(charge);
    }

    private BigDecimal marginPct(ChangeRequest cr) {
        if (cr.getProposedPrice().signum() == 0) return BigDecimal.ZERO;
        return FinancialCalculator.marginPct(FinancialCalculator.grossProfit(cr.getProposedPrice(), cr.getAdditionalCost()), cr.getProposedPrice());
    }

    private void record(ChangeRequest cr, String from, String to, String note) { record(cr, from, to, note, null); }

    private void record(ChangeRequest cr, String from, String to, String note, com.fasterxml.jackson.databind.JsonNode snapshot) {
        ChangeRequestHistory h = new ChangeRequestHistory();
        h.setChangeRequestId(cr.getId());
        h.setActorId(UserPrincipal.currentOrNull() == null ? null : UserPrincipal.current().userId());
        h.setFromStatus(from);
        h.setToStatus(to);
        h.setNote(note);
        if (snapshot == null) {
            Map<String, Object> s = new LinkedHashMap<>();
            s.put("status", to); s.put("additionalCost", cr.getAdditionalCost()); s.put("proposedPrice", cr.getProposedPrice()); s.put("approvedPrice", cr.getApprovedPrice());
            snapshot = json.valueToTree(s);
        }
        h.setSnapshot(snapshot);
        history.save(h);
    }

    private ChangeRequest require(UUID id) { return requests.findById(id).orElseThrow(() -> ApiException.notFound("Change request")); }
    private static String human(String s) { return s == null ? "" : s.toLowerCase().replace('_', ' '); }
}
