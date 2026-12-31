package com.revcheck.quotation;

import com.revcheck.common.exception.ApiException;
import com.revcheck.orders.entity.PurchaseOrder;
import com.revcheck.quotation.entity.QuotationVersion;
import com.revcheck.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AgreedQuote {
    private final QuotationRepository quotes;
    private final QuotationVersionRepository versions;

    public record Option(UUID id, UUID customerId, String number, int version, String currency) {}

    public List<Option> options(UUID customer) {
        return quotes.findByOrganizationIdAndCustomerIdOrderByCreatedAtDesc(UserPrincipal.current().organizationId(), customer)
                .stream().filter(q -> !"CANCELLED".equals(q.getStatus()))
                .flatMap(q -> versions.findByQuotationIdOrderByVersionDesc(q.getId()).stream()
                        .filter(v -> "CUSTOMER_ACCEPTED".equals(v.getStatus()))
                        .map(v -> new Option(q.getId(), customer, q.getNumber(), v.getVersion(), v.getCurrency())))
                .toList();
    }

    static QuotationVersion select(List<QuotationVersion> descending, Integer requested) {
        var accepted = descending.stream().filter(v -> "CUSTOMER_ACCEPTED".equals(v.getStatus()))
                .filter(v -> requested == null || v.getVersion() == requested).toList();
        if (accepted.size() != 1) throw ApiException.badRequest("Select one customer-accepted quotation version.");
        return accepted.getFirst();
    }

    public void link(PurchaseOrder po, UUID id, Integer version) {
        var v = resolve(po, id, version);
        po.setQuotationId(id);
        po.setAgreedVersion(v.getVersion());
    }

    public QuotationVersion pinned(PurchaseOrder po) {
        if (po.getAgreedVersion() == null) throw ApiException.badRequest("Confirm the accepted version on the order before verification.");
        return resolve(po, po.getQuotationId(), po.getAgreedVersion());
    }

    private QuotationVersion resolve(PurchaseOrder po, UUID id, Integer version) {
        UUID org = UserPrincipal.current().organizationId();
        if (id == null || (po.getOrganizationId() != null && !org.equals(po.getOrganizationId())))
            throw ApiException.badRequest("Invalid quotation link.");
        quotes.findById(id).filter(q -> org.equals(q.getOrganizationId()) && po.getCustomerId().equals(q.getCustomerId())
                && !"CANCELLED".equals(q.getStatus())).orElseThrow(() -> ApiException.badRequest("Select an active quotation for this customer."));
        var v = select(versions.findByQuotationIdOrderByVersionDesc(id), version);
        if (!v.getCurrency().equals(po.getCurrency())) throw ApiException.badRequest("Order and quotation currencies must match.");
        return v;
    }
}
