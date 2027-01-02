package com.revcheck.recovery;

import com.revcheck.changes.ChangeRequestRepository;
import com.revcheck.changes.ChangeRequestService;
import com.revcheck.changes.entity.ChangeRequest;
import com.revcheck.common.exception.ApiException;
import com.revcheck.common.service.SequenceService;
import com.revcheck.customer.CustomerRepository;
import com.revcheck.customer.entity.Customer;
import com.revcheck.financial.FinancialCalculator;
import com.revcheck.orders.PurchaseOrderRepository;
import com.revcheck.orders.PurchaseOrderLineRepository;
import com.revcheck.orders.entity.PurchaseOrder;
import com.revcheck.orders.entity.PurchaseOrderLine;
import com.revcheck.organization.AuditService;
import com.revcheck.recovery.entity.*;
import com.revcheck.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;

/** Customer invoices (manufacturing invoices — distinct from SaaS subscription invoices) and reconciliation. */
@Service
@RequiredArgsConstructor
public class InvoiceService {
    private final com.revcheck.integrations.WebhookDispatcher webhook;
    private final InvoiceRepository invoices;
    private final InvoiceItemRepository items;
    private final org.springframework.jdbc.core.JdbcTemplate ledger;
    private final PaymentRepository payments;
    private final RevenueRecoveryRepository recoveries;
    private final PurchaseOrderRepository orders;
    private final PurchaseOrderLineRepository poLines;
    private final CustomerRepository customers;
    private final ChangeRequestRepository changes;
    private final ChangeRequestService changeRequests;
    private final SequenceService sequences;
    private final AuditService audit;

    public record ItemInput(String description, BigDecimal quantity, BigDecimal unitPrice, UUID changeRequestId, UUID purchaseOrderLineId) {}
    public record InvoiceInput(UUID customerId, UUID purchaseOrderId, String number, String currency, BigDecimal taxAmount, LocalDate issuedAt, LocalDate dueDate, List<ItemInput> items) {}
    public record Detail(Invoice invoice, Customer customer, List<InvoiceItem> items, List<Payment> payments, List<RevenueRecovery> recoveries, PurchaseOrder order, List<Map<String,Object>> credits) {}

    @Transactional
    public Invoice create(InvoiceInput input) {
        UUID org = UserPrincipal.current().organizationId();
        Customer customer = customers.findById(input.customerId()).orElseThrow(() -> ApiException.notFound("Customer"));
        PurchaseOrder po = input.purchaseOrderId() == null ? null : orders.findById(input.purchaseOrderId()).orElseThrow(() -> ApiException.notFound("Purchase order"));
        if (po != null && !customer.getId().equals(po.getCustomerId())) throw ApiException.badRequest("Order and invoice customers must match.");
        if (input.items() == null || input.items().isEmpty()) throw ApiException.badRequest("Add at least one invoice line.");
        Invoice inv = new Invoice();
        inv.setCustomerId(customer.getId());
        inv.setPurchaseOrderId(input.purchaseOrderId());
        inv.setNumber(input.number() == null || input.number().isBlank() ? sequences.next(org, "INV") : input.number().trim());
        inv.setCurrency(input.currency() == null ? customer.getCurrency() : input.currency().toUpperCase());
        if (po != null && !inv.getCurrency().equals(po.getCurrency())) throw ApiException.badRequest("Order and invoice currencies must match.");
        if (input.taxAmount() != null && (input.taxAmount().signum() < 0 || input.taxAmount().stripTrailingZeros().scale() > 2))
            throw ApiException.badRequest("Enter a non-negative tax amount with at most two decimal places.");
        inv.setTaxAmount(FinancialCalculator.money(input.taxAmount()));
        inv.setIssuedAt(input.issuedAt() == null ? LocalDate.now() : input.issuedAt());
        inv.setDueDate(input.dueDate() == null ? LocalDate.now().plusDays(customer.getPaymentTermsDays()) : input.dueDate());
        invoices.save(inv);
        BigDecimal subtotal = BigDecimal.ZERO;
        int i = 0;
        for (ItemInput it : input.items() == null ? List.<ItemInput>of() : input.items()) {
            InvoiceItem li = new InvoiceItem();
            li.setInvoiceId(inv.getId());
            li.setDescription(it.description());
            li.setQuantity(it.quantity() == null ? BigDecimal.ONE : it.quantity());
            li.setUnitPrice(FinancialCalculator.nz(it.unitPrice()));
            li.setLineTotal(FinancialCalculator.lineRevenue(li.getQuantity(), li.getUnitPrice(), null));
            li.setChangeRequestId(it.changeRequestId());
            li.setPurchaseOrderLineId(it.purchaseOrderLineId());
            li.setSortOrder(i++);
            if (li.getQuantity().signum() <= 0 || li.getUnitPrice().signum() < 0) throw ApiException.badRequest("Check the invoice quantity and price.");
            if (li.getPurchaseOrderLineId() != null) {
                var line = poLines.findById(li.getPurchaseOrderLineId()).orElseThrow(() -> ApiException.notFound("Order line"));
                if (po == null || !po.getId().equals(line.getPurchaseOrderId()) || li.getChangeRequestId() != null)
                    throw ApiException.badRequest("Each line must belong to this order or to one approved change.");
            }
            if (li.getChangeRequestId() != null) {
                var change = changes.findById(li.getChangeRequestId()).orElseThrow(() -> ApiException.notFound("Change"));
                if (po == null || !po.getId().equals(change.getPurchaseOrderId()) || change.getApprovedPrice() == null
                    || !inv.getCurrency().equals(change.getCurrency()) || change.getApprovedPrice().compareTo(li.getLineTotal()) != 0)
                    throw ApiException.badRequest("Check the approved change, amount and currency.");
            }
            items.save(li);
            subtotal = subtotal.add(li.getLineTotal());
            if (it.changeRequestId() != null) linkChange(it.changeRequestId(), inv);
        }
        inv.setSubtotal(FinancialCalculator.money(subtotal));
        inv.setTotal(FinancialCalculator.money(subtotal.add(inv.getTaxAmount())));
        invoices.save(inv);
        reconcile(inv.getId());
        audit.log("INVOICE_CREATED", "Invoice", inv.getId(), inv.getNumber(), null, null);
        return inv;
    }

    // Invoice unit prices are net of both discounts. Never silently round a
    // four-decimal rate into a different order total or discount approved extras.
    private static BigDecimal netRate(PurchaseOrder po, PurchaseOrderLine line) {
        return line.getUnitPrice().multiply(BigDecimal.ONE.subtract(line.getDiscountPct().movePointLeft(2)))
                .multiply(BigDecimal.ONE.subtract(po.getDiscountPct().movePointLeft(2)))
                .setScale(4, RoundingMode.HALF_UP);
    }

    /** Creates an invoice for an order from its lines plus all approved (not yet invoiced) change requests. */
    @Transactional
    public Invoice createFromOrder(UUID purchaseOrderId, BigDecimal taxAmount, boolean includeApprovedChanges) {
        return createFromOrder(purchaseOrderId,taxAmount,includeApprovedChanges,null);
    }

    @Transactional
    public Invoice createFromOrder(UUID purchaseOrderId, BigDecimal taxAmount, boolean includeApprovedChanges, Map<UUID,BigDecimal> targets) {
        if (targets!=null && (targets.isEmpty() || targets.size()>200 || includeApprovedChanges))
            throw ApiException.badRequest("Choose order lines only for a partial invoice.");
        PurchaseOrder po = orders.findByOrganizationIdAndId(UserPrincipal.current().organizationId(), purchaseOrderId).orElseThrow(() -> ApiException.notFound("Purchase order"));
        if (!Set.of("APPROVED", "IN_PRODUCTION", "COMPLETED").contains(po.getStatus()))
            throw ApiException.conflict("NOT_APPROVED", "Approve the purchase order before invoicing.");
        if (taxAmount == null) throw ApiException.badRequest("Confirm invoice tax. Enter zero if no tax applies.");
        Map<UUID, BigDecimal> billed = billedQuantities(po.getOrganizationId(), po.getId());
        List<ItemInput> lines = new ArrayList<>();
        BigDecimal fullNet = BigDecimal.ZERO;
        for (PurchaseOrderLine l : poLines.findByPurchaseOrderIdOrderBySortOrderAsc(purchaseOrderId)) {
            BigDecimal rate = netRate(po, l);
            BigDecimal fullLine = FinancialCalculator.lineRevenue(l.getQuantity(), rate, null);
            fullNet = fullNet.add(fullLine);
            if (targets!=null && !targets.containsKey(l.getId())) continue;
            BigDecimal target = targets==null ? l.getQuantity() : targets.get(l.getId());
            BigDecimal prior = billed.getOrDefault(l.getId(), BigDecimal.ZERO);
            if (targets!=null && (target==null || target.compareTo(prior)<=0 || target.compareTo(l.getQuantity())>0
                    || target.stripTrailingZeros().scale()>4))
                throw ApiException.badRequest("Cumulative quantity must exceed the billed quantity and stay within the order.");
            BigDecimal remaining = target.subtract(prior);
            if (remaining.signum()>0 && FinancialCalculator.lineRevenue(prior,rate,null)
                    .add(FinancialCalculator.lineRevenue(remaining,rate,null))
                    .compareTo(FinancialCalculator.lineRevenue(target,rate,null))!=0)
                throw ApiException.conflict("REVIEW_ROUNDING","Choose a different split to preserve invoice rounding.");
            if (remaining.signum() > 0) lines.add(new ItemInput(l.getDescription(), remaining, rate, null, l.getId()));
        }
        if (targets!=null && targets.size()!=lines.size()) throw ApiException.badRequest("Select lines from this order.");
        if (!lines.isEmpty() && fullNet.compareTo(FinancialCalculator.lineRevenue(BigDecimal.ONE, po.getSubtotal(), po.getDiscountPct())) != 0) {
            throw ApiException.conflict("REVIEW_DISCOUNT", "Rounding changes the discounted subtotal. Review the invoice manually.");
        }
        if (includeApprovedChanges) {
            for (ChangeRequest cr : changes.findByOrganizationIdAndPurchaseOrderId(po.getOrganizationId(), po.getId())) {
                if (("APPROVED".equals(cr.getStatus()) || "IMPLEMENTED".equals(cr.getStatus())) && cr.getApprovedPrice() != null && cr.getInvoiceId() == null) {
                    lines.add(new ItemInput("Additional work: " + cr.getTitle() + " (" + cr.getNumber() + ")", BigDecimal.ONE, cr.getApprovedPrice(), cr.getId(), null));
                }
            }
        }
        if (lines.isEmpty()) throw ApiException.conflict("ALREADY_BILLED", "There are no unbilled lines or approved extras on this order.");
        return create(new InvoiceInput(po.getCustomerId(), po.getId(), null, po.getCurrency(), taxAmount, null, null, lines));
    }

    /**
     * Reconciliation: every order line and every approved change must appear on the invoice with the agreed amount.
     * Marks items MATCHED / MISSING_FROM_INVOICE / UNEXPECTED and creates recovery records for unbilled approved work.
     */
    @Transactional
    public Invoice reconcile(UUID invoiceId) {
        Invoice inv = invoices.findById(invoiceId).orElseThrow(() -> ApiException.notFound("Invoice"));
        List<InvoiceItem> its = items.findByInvoiceIdOrderBySortOrderAsc(invoiceId);
        Map<UUID, BigDecimal> billed = billedQuantities(inv);
        PurchaseOrder order = inv.getPurchaseOrderId() == null ? null : orders.findById(inv.getPurchaseOrderId()).orElse(null);
        for (InvoiceItem it : its) {
            if (placeholder(it)) continue;
            boolean matches = false;
            if (it.getPurchaseOrderLineId() != null) {
                var line = poLines.findById(it.getPurchaseOrderLineId()).orElse(null);
                matches = line != null && line.getPurchaseOrderId().equals(inv.getPurchaseOrderId())
                        && order != null && netRate(order, line).compareTo(it.getUnitPrice()) == 0
                        && billed.getOrDefault(line.getId(), BigDecimal.ZERO).compareTo(line.getQuantity()) <= 0;
            } else if (it.getChangeRequestId() != null) {
                var change = changes.findById(it.getChangeRequestId()).orElse(null);
                matches = change != null && inv.getId().equals(change.getInvoiceId())
                        && change.getApprovedPrice() != null && change.getApprovedPrice().compareTo(it.getLineTotal()) == 0;
            }
            it.setVerificationStatus(matches ? "MATCHED" : "UNEXPECTED_ON_INVOICE");
        }
        if (inv.getPurchaseOrderId() != null) {
            for (ChangeRequest cr : changes.findByOrganizationIdAndPurchaseOrderId(inv.getOrganizationId(), inv.getPurchaseOrderId())) {
                boolean onInvoice = its.stream().anyMatch(it -> cr.getId().equals(it.getChangeRequestId()));
                if (cr.getApprovedPrice() != null && cr.getApprovedPrice().signum() > 0 && Set.of("APPROVED", "IMPLEMENTED").contains(cr.getStatus()) && !onInvoice) {
                    ensureRecovery(inv, cr, "Approved change not invoiced: " + cr.getTitle());

                }
            }
        }
        invoices.save(inv);
        audit.log("INVOICE_RECONCILED", "Invoice", inv.getId(), inv.getNumber(), null, null);
        return inv;
    }

    private void ensureRecovery(Invoice inv, ChangeRequest cr, String description) {
        boolean exists = recoveries.findByChangeRequestId(cr.getId()).stream().anyMatch(r -> !"WAIVED".equals(r.getStatus()) && !"WRITTEN_OFF".equals(r.getStatus()));
        if (exists) return;
        RevenueRecovery r = new RevenueRecovery();
        r.setPurchaseOrderId(cr.getPurchaseOrderId());
        r.setChangeRequestId(cr.getId());
        r.setType("ADDITIONAL_CHARGE");
        r.setDescription(description + " (" + cr.getNumber() + ")");
        r.setAmount(cr.getApprovedPrice());
        r.setCurrency(cr.getCurrency());
        r.setStatus("PENDING");
        recoveries.save(r);
        webhook.publish(cr.getOrganizationId(), "CHARGE_MISSING", cr.getPurchaseOrderId(), cr.getId());
    }

    private void linkChange(UUID changeRequestId, Invoice inv) {
        changeRequests.markInvoiced(changeRequestId, inv.getId());
        recoveries.findByChangeRequestId(changeRequestId).forEach(r -> { r.setStatus("INVOICED"); r.setInvoiceId(inv.getId()); r.setInvoicedAt(Instant.now()); recoveries.save(r); });
    }

    @Transactional
    public Invoice recordPayment(UUID invoiceId, BigDecimal amount, String method, String reference) {
        return recordPayment(invoiceId, amount, method, reference, null);
    }

    @Transactional
    public Invoice recordPayment(UUID invoiceId, BigDecimal amount, String method, String reference, UUID requestId) {
        Invoice inv = invoices.findByOrganizationIdAndId(UserPrincipal.current().organizationId(), invoiceId)
                .orElseThrow(() -> ApiException.notFound("Invoice"));
        if (amount == null || amount.signum() <= 0 || amount.stripTrailingZeros().scale() > 2)
            throw ApiException.badRequest("Enter a positive payment with at most two decimal places.");
        if (method != null && "CREDIT_NOTE".equalsIgnoreCase(method.strip()))
            throw ApiException.badRequest("Use Record credit note instead of recording a payment.");
        if ("CANCELLED".equals(inv.getStatus())) throw ApiException.badRequest("Cancelled invoices cannot receive payments.");
        if (requestId != null) {
            for (Payment prior : payments.findByInvoiceIdOrderByPaidAtDesc(invoiceId)) {
                if (!requestId.equals(prior.getRequestId())) continue;
                if (prior.getAmount().compareTo(amount) != 0 || !Objects.equals(prior.getMethod(),method)
                        || !Objects.equals(prior.getReference(),reference))
                    throw ApiException.conflict("PAYMENT_CHANGED", "This payment was recorded with different details. Refresh the invoice.");
                return inv;
            }
        }
        if (amount.compareTo(inv.balance()) > 0) throw ApiException.badRequest("Payment exceeds the outstanding balance of " + inv.balance() + ".");
        Payment p = new Payment();
        p.setInvoiceId(invoiceId);
        p.setRequestId(requestId);
        p.setAmount(FinancialCalculator.money(amount));
        p.setCurrency(inv.getCurrency());
        p.setMethod(method);
        p.setReference(reference);
        payments.save(p);
        inv.setPaidAmount(FinancialCalculator.money(inv.getPaidAmount().add(amount)));
        inv.setStatus(inv.balance().signum() > 0 ? "PARTIALLY_PAID" :
                inv.getCreditedAmount().signum() > 0 ? "SETTLED_WITH_CREDIT" : "PAID");
        invoices.save(inv);
        if (inv.getPurchaseOrderId() != null) {
            boolean fullyPaid = "PAID".equals(inv.getStatus());
            for (RevenueRecovery r : recoveries.findByOrganizationIdAndPurchaseOrderId(inv.getOrganizationId(), inv.getPurchaseOrderId())) {
                if (!invoiceId.equals(r.getInvoiceId())) continue;
                if ("INVOICED".equals(r.getStatus()) || "PARTIALLY_PAID".equals(r.getStatus())) {
                    r.setStatus(fullyPaid ? "PAID" : "PARTIALLY_PAID");
                    if (fullyPaid) r.setPaidAt(Instant.now());
                    recoveries.save(r);
                }
            }
            for (ChangeRequest cr : changes.findByOrganizationIdAndPurchaseOrderId(inv.getOrganizationId(), inv.getPurchaseOrderId())) {
                if (inv.getId().equals(cr.getInvoiceId()) && ("INVOICED".equals(cr.getStatus()) || "PARTIALLY_PAID".equals(cr.getStatus()))) changeRequests.recordPayment(cr.getId(), fullyPaid);
            }
        }
        audit.log("PAYMENT_RECORDED", "Invoice", invoiceId, inv.getNumber(), null, null);
        return inv;
    }

    /** Mirror an issued credit note without increasing cash receipts or changing the original bill. */
    @Transactional
    public Invoice credit(UUID id, String reference, String reason, BigDecimal amount) {
        var principal = UserPrincipal.current();
        var org = principal.organizationId();
        Invoice inv = invoices.findByOrganizationIdAndId(org,id).orElseThrow(() -> ApiException.notFound("Invoice"));
        String ref = reference.strip().toUpperCase(Locale.ROOT);
        if (ref.length() > 80) throw ApiException.badRequest("Shorten the credit reference.");
        var prior = ledger.queryForList("select invoice_id,amount,reason from invoice_credits where organization_id=? and reference=?",org,ref);
        if (!prior.isEmpty()) {
            var row = prior.get(0);
            if (id.equals(row.get("invoice_id")) && amount.compareTo((BigDecimal) row.get("amount")) == 0
                    && reason.strip().equals(row.get("reason"))) return inv;
            throw ApiException.conflict("CREDIT_CONFLICT", "This credit reference is already in use.");
        }
        if (!Set.of("ISSUED","OVERDUE","PARTIALLY_PAID").contains(inv.getStatus()) ||
                amount.signum() <= 0 || amount.compareTo(inv.balance()) > 0)
            throw ApiException.badRequest("The credit must be positive and within the open balance.");
        if (items.findByInvoiceIdOrderBySortOrderAsc(id).stream().anyMatch(line -> line.getChangeRequestId()!=null))
            throw ApiException.conflict("ALLOCATE_CREDIT", "Invoices with additional work need a line-level allocation. Review with finance.");
        int inserted = ledger.update("""
                insert into invoice_credits (organization_id,invoice_id,reference,amount,reason,created_by)
                values (?,?,?,?,?,?) on conflict do nothing
                """,org,id,ref,amount,reason.strip(),principal.userId());
        if (inserted != 1) throw ApiException.conflict("CREDIT_CONFLICT","Refresh and check this credit reference.");
        inv.setCreditedAmount(inv.getCreditedAmount().add(amount));
        if (inv.balance().signum()==0) inv.setStatus("SETTLED_WITH_CREDIT");
        audit.log("CREDIT_RECORDED","Invoice",id,inv.getNumber(),null,null);
        return invoices.save(inv);
    }

    private boolean placeholder(InvoiceItem item) {
        return item.getQuantity().signum() == 0 && item.getDescription().startsWith("[Missing from invoice]");
    }

    private Map<UUID,BigDecimal> billedQuantities(Invoice invoice) {
        return billedQuantities(invoice.getOrganizationId(), invoice.getPurchaseOrderId());
    }

    @Transactional
    public Map<UUID,BigDecimal> billedForOrder(UUID orderId) {
        UUID org=UserPrincipal.current().organizationId();
        orders.findByOrganizationIdAndId(org,orderId).orElseThrow(()->ApiException.notFound("Purchase order"));
        return billedQuantities(org,orderId);
    }

    private Map<UUID,BigDecimal> billedQuantities(UUID organizationId, UUID orderId) {
        Map<UUID,BigDecimal> totals = new HashMap<>();
        if (orderId == null) return totals;
        for (Invoice related : invoices.findByOrganizationIdAndPurchaseOrderId(organizationId, orderId)) {
            if ("CANCELLED".equals(related.getStatus())) continue;
            for (InvoiceItem line : items.findByInvoiceIdOrderBySortOrderAsc(related.getId())) {
                if (line.getPurchaseOrderLineId() != null && !placeholder(line))
                    totals.merge(line.getPurchaseOrderLineId(), line.getQuantity(), BigDecimal::add);
            }
        }
        return totals;
    }

    @Transactional(readOnly = true)
    public Detail detail(UUID id) {
        Invoice inv = invoices.findById(id).orElseThrow(() -> ApiException.notFound("Invoice"));
        var visible = new ArrayList<>(items.findByInvoiceIdOrderBySortOrderAsc(id).stream().filter(i -> !placeholder(i)).toList());
        var billed = billedQuantities(inv);
        if (inv.getPurchaseOrderId() != null) {
            for (var line : poLines.findByPurchaseOrderIdOrderBySortOrderAsc(inv.getPurchaseOrderId())) {
                var remaining = line.getQuantity().subtract(billed.getOrDefault(line.getId(),BigDecimal.ZERO));
                if (remaining.signum() <= 0) continue;
                // Presentation only. Never persist a synthetic row as an invoice item.
                var gap = new InvoiceItem();
                gap.setId(line.getId());
                gap.setInvoiceId(id);
                gap.setPurchaseOrderLineId(line.getId());
                gap.setDescription("Unbilled across order · " + line.getDescription());
                gap.setQuantity(remaining);
                gap.setVerificationStatus("MISSING_FROM_INVOICE");
                visible.add(gap);
            }
        }
        var related = inv.getPurchaseOrderId() == null ? List.<RevenueRecovery>of() :
                recoveries.findByOrganizationIdAndPurchaseOrderId(inv.getOrganizationId(),inv.getPurchaseOrderId())
                    .stream().filter(r -> id.equals(r.getInvoiceId()) || r.getInvoiceId() == null).toList();
        return new Detail(inv, customers.findById(inv.getCustomerId()).orElse(null), visible,
                payments.findByInvoiceIdOrderByPaidAtDesc(id), related,
                inv.getPurchaseOrderId() == null ? null : orders.findById(inv.getPurchaseOrderId()).orElse(null),
                ledger.queryForList("select reference,amount,reason,created_at from invoice_credits where organization_id=? and invoice_id=? order by created_at desc", inv.getOrganizationId(),id));
    }
}
