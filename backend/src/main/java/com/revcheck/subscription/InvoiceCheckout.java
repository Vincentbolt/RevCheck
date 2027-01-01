package com.revcheck.subscription;

import com.revcheck.common.exception.ApiException;
import com.fasterxml.jackson.databind.JsonNode;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import java.net.URI;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class InvoiceCheckout {
    private final BillingRecordRepository billing;
    @Value("${RAZORPAY_KEY_ID:}") private String key;
    @Value("${RAZORPAY_KEY_SECRET:}") private String secret;
    @Value("${revcheck.payments.razorpay.secret:}") private String webhook;

    boolean configured() { return !key.isBlank() && !secret.isBlank() && !webhook.isBlank(); }

    // The amount, invoice reference and tenant come only from the server.
    @Transactional
    public String link(UUID org, UUID id) {
        if (!configured()) throw ApiException.forbidden("Hosted checkout is not configured.");
        var bill = billing.findLockedById(id).filter(b -> org.equals(b.getOrganizationId()))
                .orElseThrow(() -> ApiException.notFound("Invoice"));
        if (!"PENDING".equals(bill.getStatus()) || !"INR".equals(bill.getCurrency()) || bill.getAmount().signum() <= 0)
            throw ApiException.badRequest("Choose a pending INR invoice.");
        if (bill.getCheckoutUrl() != null) return bill.getCheckoutUrl();
        var factory = new org.springframework.http.client.SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(4000);
        factory.setReadTimeout(8000);
        try {
            JsonNode response = RestClient.builder().requestFactory(factory).build().post()
                    .uri("https://api.razorpay.com/v1/payment_links/")
                    .headers(h -> h.setBasicAuth(key, secret))
                    .body(Map.of("amount", bill.getAmount().movePointRight(2).longValueExact(),
                            "currency", "INR", "accept_partial", false, "reference_id", id.toString(),
                            "description", "RevCheck " + bill.getInvoiceNumber(),
                            "notes", Map.of("billingRecordId", id.toString())))
                    .retrieve().body(JsonNode.class);
            URI url = URI.create(response == null ? "" : response.path("short_url").asText());
            if ("https".equals(url.getScheme()) && "rzp.io".equals(url.getHost())) {
                bill.setCheckoutUrl(url.toString());
                return url.toString();
            }
        } catch (RestClientException | IllegalArgumentException ignored) {
            // Keep provider errors and authorization headers out of customer-facing messages.
        }
        throw new ApiException(HttpStatus.BAD_GATEWAY, "CHECKOUT_UNAVAILABLE", "Could not create a payment link. Contact billing support.");
    }
}
