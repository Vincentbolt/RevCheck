package com.revcheck.customer;

import com.fasterxml.jackson.databind.JsonNode;
import com.revcheck.common.api.ApiResponse;
import com.revcheck.common.exception.ApiException;
import com.revcheck.common.service.SequenceService;
import com.revcheck.customer.entity.Customer;
import com.revcheck.customer.entity.CustomerContact;
import com.revcheck.customer.entity.PricingAgreement;
import com.revcheck.organization.AuditService;
import com.revcheck.security.UserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/customers")
@RequiredArgsConstructor
public class CustomerController {
    private final CustomerRepository customers;
    private final CustomerContactRepository contacts;
    private final PricingAgreementRepository agreements;
    private final CustomerIntelligence intelligence;
    private final SequenceService sequences;
    private final AuditService audit;

    public record CustomerRequest(@NotBlank String name, String code, String legalName, String email, String phone, String website, String taxId,
                                  JsonNode billingAddress, JsonNode shippingAddress, String currency, Integer paymentTermsDays, String status, String notes) {}
    public record ContactRequest(@NotBlank String name, String email, String phone, String designation, Boolean isPrimary) {}
    public record AgreementRequest(UUID productId, String agreementNumber, @NotNull @DecimalMin("0") BigDecimal price, String currency,
                                   BigDecimal minQty, BigDecimal maxQty, BigDecimal discountPct, Integer paymentTermsDays, LocalDate validFrom, LocalDate validTo, String notes) {}

    @GetMapping
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:customers:read')")
    public ApiResponse<List<Customer>> list(@RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "15") int pageSize,
                                            @RequestParam(required = false) String q, @RequestParam(required = false) String status,
                                            @RequestParam(defaultValue = "name") String sortBy, @RequestParam(defaultValue = "asc") String sortDir) {
        Pageable p = PageRequest.of(Math.max(0, page - 1), Math.min(100, pageSize), Sort.by(Sort.Direction.fromString(sortDir), sortBy));
        Page<Customer> result = (q == null || q.isBlank())
                ? customers.findByOrganizationId(UserPrincipal.current().organizationId(), p)
                : customers.findByOrganizationIdAndNameContainingIgnoreCaseOrOrganizationIdAndCodeContainingIgnoreCase(
                        UserPrincipal.current().organizationId(), q, UserPrincipal.current().organizationId(), q, p);
        return ApiResponse.page(result);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:customers:read')")
    public ApiResponse<Customer> get(@PathVariable UUID id) { return ApiResponse.ok(require(id)); }

    @GetMapping("/{id}/contacts")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:customers:read')")
    public ApiResponse<List<CustomerContact>> contacts(@PathVariable UUID id) { return ApiResponse.list(contacts.findByCustomerIdOrderByIsPrimaryDesc(id)); }

    @GetMapping("/{id}/agreements")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:customers:read')")
    public ApiResponse<List<PricingAgreement>> agreements(@PathVariable UUID id) { return ApiResponse.list(agreements.findByCustomerIdOrderByMinQtyAsc(id)); }

    @GetMapping("/{id}/intelligence")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:customers:read')")
    public ApiResponse<CustomerIntelligence.View> intelligenceView(@PathVariable UUID id, @RequestParam(defaultValue = "12") int months) {
        return ApiResponse.ok(intelligence.forCustomer(require(id), months));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:customers:write')")
    public ApiResponse<Customer> create(@Valid @RequestBody CustomerRequest req) {
        if (req.name() == null || req.name().isBlank()) throw ApiException.badRequest("Customer name is required.");
        String code = req.code() != null && !req.code().isBlank() ? req.code().trim().toUpperCase()
                : sequences.next(UserPrincipal.current().organizationId(), "CUST");
        if (customers.existsByOrganizationIdAndCodeIgnoreCase(UserPrincipal.current().organizationId(), code)) throw ApiException.conflict("CODE_IN_USE", "Customer code " + code + " is already in use.");
        Customer c = new Customer();
        apply(c, req);
        c.setCode(code);
        customers.save(c);
        audit.log("CUSTOMER_CREATED", "Customer", c.getId(), c.getName(), null, null);
        return ApiResponse.ok(c);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:customers:write')")
    public ApiResponse<Customer> update(@PathVariable UUID id, @Valid @RequestBody CustomerRequest req) {
        Customer c = require(id);
        apply(c, req);
        if (req.code() != null && !req.code().isBlank()) c.setCode(req.code().trim().toUpperCase());
        customers.save(c);
        audit.log("CUSTOMER_UPDATED", "Customer", c.getId(), c.getName(), null, null);
        return ApiResponse.ok(c);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:customers:write')")
    public ApiResponse<Void> delete(@PathVariable UUID id) {
        Customer c = require(id);
        if (customers.countOrders(UserPrincipal.current().organizationId(), id) > 0) throw ApiException.conflict("CUSTOMER_IN_USE", "This customer has orders and cannot be deleted. Set it to inactive instead.");
        contacts.deleteByCustomerId(id);
        agreements.deleteByCustomerId(id);
        customers.delete(c);
        audit.log("CUSTOMER_DELETED", "Customer", id, c.getName(), null, null);
        return ApiResponse.ok(null);
    }

    @PostMapping("/{id}/contacts")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:customers:write')")
    public ApiResponse<CustomerContact> addContact(@PathVariable UUID id, @Valid @RequestBody ContactRequest req) {
        require(id);
        CustomerContact cc = new CustomerContact();
        cc.setCustomerId(id);
        cc.setName(req.name());
        cc.setEmail(req.email());
        cc.setPhone(req.phone());
        cc.setDesignation(req.designation());
        cc.setPrimary(req.isPrimary() != null && req.isPrimary());
        return ApiResponse.ok(contacts.save(cc));
    }

    @DeleteMapping("/{id}/contacts/{contactId}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:customers:write')")
    public ApiResponse<Void> removeContact(@PathVariable UUID id, @PathVariable UUID contactId) {
        CustomerContact cc = contacts.findById(contactId).orElseThrow(() -> ApiException.notFound("Contact"));
        if (!cc.getCustomerId().equals(id)) throw ApiException.notFound("Contact");
        contacts.delete(cc);
        return ApiResponse.ok(null);
    }

    @PostMapping("/{id}/agreements")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:customers:write')")
    public ApiResponse<PricingAgreement> addAgreement(@PathVariable UUID id, @Valid @RequestBody AgreementRequest req) {
        require(id);
        PricingAgreement a = new PricingAgreement();
        a.setCustomerId(id);
        a.setProductId(req.productId());
        a.setAgreementNumber(req.agreementNumber());
        a.setPrice(req.price());
        a.setCurrency(req.currency() == null ? "INR" : req.currency().toUpperCase());
        a.setMinQty(req.minQty() == null ? BigDecimal.ONE : req.minQty());
        a.setMaxQty(req.maxQty());
        a.setDiscountPct(req.discountPct() == null ? BigDecimal.ZERO : req.discountPct());
        a.setPaymentTermsDays(req.paymentTermsDays());
        a.setValidFrom(req.validFrom());
        a.setValidTo(req.validTo());
        a.setNotes(req.notes());
        return ApiResponse.ok(agreements.save(a));
    }

    @DeleteMapping("/{id}/agreements/{agreementId}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:customers:write')")
    public ApiResponse<Void> removeAgreement(@PathVariable UUID id, @PathVariable UUID agreementId) {
        PricingAgreement a = agreements.findById(agreementId).orElseThrow(() -> ApiException.notFound("Pricing agreement"));
        if (!a.getCustomerId().equals(id)) throw ApiException.notFound("Pricing agreement");
        agreements.delete(a);
        return ApiResponse.ok(null);
    }

    private void apply(Customer c, CustomerRequest r) {
        c.setName(r.name().trim());
        c.setLegalName(r.legalName());
        c.setEmail(r.email());
        c.setPhone(r.phone());
        c.setWebsite(r.website());
        c.setTaxId(r.taxId());
        c.setBillingAddress(r.billingAddress());
        c.setShippingAddress(r.shippingAddress());
        if (r.currency() != null && r.currency().matches("[A-Za-z]{3}")) c.setCurrency(r.currency().toUpperCase());
        if (r.paymentTermsDays() != null) c.setPaymentTermsDays(r.paymentTermsDays());
        if (r.status() != null) c.setStatus(r.status());
        c.setNotes(r.notes());
    }

    private Customer require(UUID id) {
        return customers.findById(id).orElseThrow(() -> ApiException.notFound("Customer"));
    }
}
