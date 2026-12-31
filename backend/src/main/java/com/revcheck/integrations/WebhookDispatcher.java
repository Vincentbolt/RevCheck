package com.revcheck.integrations;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.revcheck.common.context.TenantContext;
import com.revcheck.common.service.SequenceService;
import com.revcheck.integrations.entity.WebhookDelivery;
import com.revcheck.integrations.entity.WebhookEndpoint;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.HexFormat;
import java.util.UUID;

/** Transactional-outbox webhook delivery with HMAC signatures and exponential retries. */
@Slf4j
@Service
@RequiredArgsConstructor
public class WebhookDispatcher {
    private final WebhookEndpointRepository endpoints;
    private final WebhookDeliveryRepository deliveries;
    private final ObjectMapper json;

    @Transactional
    public int publish(UUID org, String event, Object payload) {
        JsonNode body = json.valueToTree(payload);
        int n = 0;
        for (WebhookEndpoint ep : endpoints.findByOrganizationIdAndIsActiveTrue(org)) {
            boolean wants = ep.getEvents() == null || ep.getEvents().isEmpty() || ep.getEvents().toString().contains("\"*\"") || ep.getEvents().toString().toUpperCase().contains("\"" + event.toUpperCase() + "\"");
            if (!wants) continue;
            WebhookDelivery d = new WebhookDelivery();
            d.setEndpointId(ep.getId());
            d.setEvent(event);
            d.setPayload(body);
            d.setNextRetryAt(Instant.now());
            deliveries.save(d);
            n++;
        }
        return n;
    }

    @Async("jobExecutor")
    public void deliverAsync(UUID deliveryId, UUID org) { TenantContext.runAs(org, () -> deliver(deliveryId)); }

    @Scheduled(fixedDelayString = "30000")
    @Transactional
    public void retryPending() {
        for (WebhookDelivery d : deliveries.findByStatusAndNextRetryAtBeforeOrderByCreatedAtAsc("PENDING", Instant.now())) deliver(d.getId());
    }

    @Transactional
    public void deliver(UUID deliveryId) {
        WebhookDelivery d = deliveries.findById(deliveryId).orElse(null);
        if (d == null || !"PENDING".equals(d.getStatus())) return;
        WebhookEndpoint ep = endpoints.findById(d.getEndpointId()).orElse(null);
        if (ep == null || !ep.isActive()) { d.setStatus("FAILED"); d.setErrorMessage("Endpoint removed or disabled"); deliveries.save(d); return; }
        String body = d.getPayload().toString();
        String signature = hmac(ep.getSecret(), body);
        try {
            var response = RestClient.create().post().uri(ep.getUrl()).header("Content-Type", "application/json")
                    .header("X-RevCheck-Event", d.getEvent()).header("X-RevCheck-Signature", "sha256=" + signature).header("X-RevCheck-Delivery", d.getId().toString())
                    .body(body).retrieve().toEntity(String.class);
            d.setResponseCode(response.getStatusCode().value());
            d.setAttempts(d.getAttempts() + 1);
            d.setStatus(response.getStatusCode().is2xxSuccessful() ? "DELIVERED" : "FAILED");
            d.setDeliveredAt(Instant.now());
            if (!"DELIVERED".equals(d.getStatus())) d.setErrorMessage("HTTP " + response.getStatusCode().value());
        } catch (Exception e) {
            d.setAttempts(d.getAttempts() + 1);
            if (d.getAttempts() >= 6) { d.setStatus("FAILED"); d.setErrorMessage(abbreviate(e.getMessage())); }
            else d.setNextRetryAt(Instant.now().plusSeconds((long) Math.pow(4, d.getAttempts())));
            if (d.getErrorMessage() == null) d.setErrorMessage(abbreviate(e.getMessage()));
        }
        deliveries.save(d);
    }

    private static String hmac(String secret, String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) { throw new IllegalStateException(e); }
    }
    private static String abbreviate(String s) { return s == null ? "Delivery failed" : s.substring(0, Math.min(450, s.length())); }
}
