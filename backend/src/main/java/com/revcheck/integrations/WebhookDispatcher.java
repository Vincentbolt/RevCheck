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

    private final OutboundPolicy outbound;
    private final com.revcheck.subscription.UsageService usage;
    public static final java.util.Set<String> EVENTS = java.util.Set.of("CHANGE_APPROVED", "CHARGE_MISSING");

    @Transactional
    public void publish(UUID org, String event, UUID orderId, UUID changeId) {
        if (!EVENTS.contains(event) || !usage.hasFeature(org, "WEBHOOKS")) return;
        for (WebhookEndpoint ep : endpoints.findByOrganizationIdAndIsActiveTrue(org)) {
            // Legacy '*' endpoints opted into pings only. Only new explicit event subscriptions receive IDs.
            if (ep.getEvents() == null || !ep.getEvents().isArray()) continue;
            for (JsonNode name : ep.getEvents()) {
                if (event.equals(name.asText())) {
                    queue(ep, event, java.util.Map.of("orderId", orderId, "changeId", changeId, "at", Instant.now().toString()));
                    break;
                }
            }
        }
    }

    @Transactional
    public int ping(WebhookEndpoint ep) {
        if (!ep.isActive()) return 0;
        outbound.checked(ep.getUrl());
        queue(ep, "ping", java.util.Map.of("message", "RevCheck webhook test", "at", Instant.now().toString()));
        return 1;
    }

    private void queue(WebhookEndpoint ep, String event, Object payload) {
        WebhookDelivery d = new WebhookDelivery();
        d.setEndpointId(ep.getId());
        d.setOrganizationId(ep.getOrganizationId());
        d.setEvent(event);
        d.setPayload(json.valueToTree(payload));
        d.setNextRetryAt(Instant.now());
        deliveries.save(d);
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
        if (ep == null || !ep.isActive() || !ep.getOrganizationId().equals(d.getOrganizationId()) || !usage.hasFeature(d.getOrganizationId(), "WEBHOOKS")) { d.setStatus("FAILED"); d.setErrorMessage("Endpoint removed or disabled"); deliveries.save(d); return; }
        String body = d.getPayload().toString();
        String signature = hmac(ep.getSecret(), body);
        try {
            var response = outbound.client().post().uri(outbound.checked(ep.getUrl())).header("Content-Type", "application/json")
                    .header("X-RevCheck-Event", d.getEvent()).header("X-RevCheck-Signature", "sha256=" + signature).header("X-RevCheck-Delivery", d.getId().toString())
                    .body(body).retrieve().toBodilessEntity();
            d.setResponseCode(response.getStatusCode().value());
            d.setAttempts(d.getAttempts() + 1);
            d.setStatus(response.getStatusCode().is2xxSuccessful() ? "DELIVERED" : "FAILED");
            if ("DELIVERED".equals(d.getStatus())) { d.setDeliveredAt(Instant.now()); d.setErrorMessage(null); }
            if (!"DELIVERED".equals(d.getStatus())) d.setErrorMessage("HTTP " + response.getStatusCode().value());
        } catch (Exception e) {
            d.setAttempts(d.getAttempts() + 1);
            if (d.getAttempts() >= 6) { d.setStatus("FAILED"); d.setErrorMessage("Delivery failed. Verify destination and response status."); }
            else d.setNextRetryAt(Instant.now().plusSeconds((long) Math.pow(4, d.getAttempts())));
            if (d.getErrorMessage() == null) d.setErrorMessage("Delivery failed. Verify destination and response status.");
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
