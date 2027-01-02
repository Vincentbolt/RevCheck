package com.revcheck.recovery;

import com.revcheck.changes.ChangeRequestRepository;
import com.revcheck.common.api.ApiResponse;
import com.revcheck.common.exception.ApiException;
import com.revcheck.customer.CustomerRepository;
import com.revcheck.orders.PurchaseOrderLineRepository;
import com.revcheck.orders.PurchaseOrderRepository;
import com.revcheck.security.UserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.*;

@RestController
@RequiredArgsConstructor
public class TallyImport {
    private final JdbcTemplate db;
    private final InvoiceRepository invoices;
    private final InvoiceService service;
    private final CustomerRepository customers;
    private final PurchaseOrderRepository orders;
    private final PurchaseOrderLineRepository lines;
    private final ChangeRequestRepository changes;

    public record Upload(@NotBlank @Size(max=500000) String csv, UUID confirmOrder, List<@jakarta.validation.constraints.NotNull @Valid Gap> reviewedGaps) {}
    public record Gap(String number, @jakarta.validation.constraints.NotNull BigDecimal amount) {}
    public record Review(UUID orderId, String customerName, TallyCsv invoice, List<Gap> gaps, UUID invoiceId) {}

    public record Batch(@jakarta.validation.constraints.NotEmpty @Size(max=20)
                        List<@jakarta.validation.constraints.NotNull @Valid Upload> invoices) {}

    /** One transaction and one review state for a batch. Never auto-confirm a second bill for the same order. */
    @PostMapping("/api/v1/invoices/tally/batch")
    @PreAuthorize("(hasAuthority('perm:*') or hasAuthority('perm:recovery:write')) and @usageService.allowed('RECOVERY')")
    @Transactional
    public ApiResponse<List<Review>> batch(@Valid @RequestBody Batch batch) {
        boolean confirming = batch.invoices().get(0).confirmOrder() != null;
        Set<String> numbers = new HashSet<>();
        Set<UUID> seenOrders = new HashSet<>();
        List<Review> results = new ArrayList<>();
        if (batch.invoices().stream().mapToInt(u -> u.csv().getBytes(java.nio.charset.StandardCharsets.UTF_8).length).sum() > 500000)
            throw ApiException.badRequest("Keep the batch under 500 KB.");
        for (Upload upload : batch.invoices()) {
            if ((upload.confirmOrder() != null) != confirming)
                throw ApiException.badRequest("Preview or confirm the entire batch together.");
            Review result = review(upload).data();
            if (!numbers.add(result.invoice().number().toLowerCase(Locale.ROOT)) || !seenOrders.add(result.orderId()))
                throw ApiException.badRequest("Use distinct invoice numbers and one invoice per order per batch.");
            results.add(result);
        }
        return ApiResponse.ok(results);
    }

    @PostMapping("/api/v1/invoices/tally")
    @PreAuthorize("(hasAuthority('perm:*') or hasAuthority('perm:recovery:write')) and @usageService.allowed('RECOVERY')")
    @Transactional
    public ApiResponse<Review> review(@Valid @RequestBody Upload upload) {
        UUID org = UserPrincipal.current().organizationId();
        var bill = TallyCsv.parse(upload.csv());
        var customer = customers.findByOrganizationIdAndCodeIgnoreCase(org, bill.customer())
                .orElseThrow(() -> ApiException.badRequest("Unknown RevCheck customer code."));
        if (upload.confirmOrder() != null) {
            // Serialize imports before reading billed status, including cross-order duplicates.
            db.queryForObject("select id from organizations where id=? for update", UUID.class, org);
            db.queryForList("select id from change_requests where organization_id=? and purchase_order_id=? for update", org, upload.confirmOrder());
        }
        var order = orders.findByOrganizationIdAndCustomerIdAndNumberIgnoreCaseAndRevisionLabel(org, customer.getId(), bill.order(), bill.revision())
                .orElseThrow(() -> ApiException.badRequest("Check customer, order number and revision."));
        if (!order.getCurrency().equals(bill.currency()) || Set.of("CANCELLED","REJECTED").contains(order.getStatus()))
            throw ApiException.badRequest("Check currency and order status.");
        if (invoices.findByOrganizationIdAndNumberIgnoreCase(org, bill.number()).isPresent())
            throw ApiException.conflict("DUPLICATE_INVOICE", "Invoice number already recorded.");
        var base = lines.findByPurchaseOrderIdOrderBySortOrderAsc(order.getId());
        var eligible = changes.findByOrganizationIdAndPurchaseOrderId(org, order.getId()).stream()
                .filter(c -> c.getInvoiceId()==null && c.getApprovedPrice()!=null && Set.of("APPROVED","IMPLEMENTED").contains(c.getStatus()))
                .sorted(Comparator.comparing(c -> c.getNumber())).toList();
        var included = new HashSet<UUID>();
        var items = new ArrayList<InvoiceService.ItemInput>();
        for (var row : bill.lines()) {
            UUID lineId = null, changeId = null;
            if (!row.poLine().isEmpty()) {
                var line = base.stream().filter(l -> Integer.toString(l.getSortOrder()+1).equals(row.poLine()))
                        .findFirst().orElseThrow(() -> ApiException.badRequest("Unknown PO line. Use numbering starting at 1."));
                lineId = line.getId();
            } else {
                var change = eligible.stream().filter(c -> c.getNumber().equals(row.change()))
                        .findFirst().orElseThrow(() -> ApiException.badRequest("Change is unknown, unapproved or already billed."));
                changeId = change.getId();
                if (!included.add(changeId) || !bill.currency().equals(change.getCurrency())
                        || change.getApprovedPrice().compareTo(row.amount())!=0)
                    throw ApiException.badRequest("Use one line per change at its full approved price and currency.");
            }
            items.add(new InvoiceService.ItemInput(row.description(),row.quantity(),row.rate(),changeId,lineId));
        }
        var gaps = eligible.stream().filter(c -> c.getApprovedPrice().signum()>0 && !included.contains(c.getId()))
                .map(c -> new Gap(c.getNumber(), c.getApprovedPrice().stripTrailingZeros())).toList();
        UUID id = null;
        if (upload.confirmOrder()!=null) {
            if (!order.getId().equals(upload.confirmOrder()) || upload.reviewedGaps()==null ||
                    !gaps.equals(upload.reviewedGaps().stream().map(g -> new Gap(g.number(),g.amount().stripTrailingZeros())).toList()))
                throw ApiException.conflict("STALE_REVIEW","Order or unbilled changes changed. Preview again.");
            var invoice = service.create(new InvoiceService.InvoiceInput(customer.getId(), order.getId(), bill.number(),
                    bill.currency(), bill.tax(), bill.date(), bill.due(), items));
            invoice.setImportSource("TALLY_CSV");
            id = invoice.getId();
        }
        return ApiResponse.ok(new Review(order.getId(), customer.getName(), bill, gaps, id));
    }
}
