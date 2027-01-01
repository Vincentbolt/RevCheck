package com.revcheck.subscription;

import com.revcheck.common.api.ApiResponse;
import com.revcheck.common.exception.ApiException;
import com.revcheck.subscription.entity.BillingRecord;
import com.revcheck.subscription.entity.SubscriptionPayment;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;

/** Verify the original request before interpreting any payment fields. */
@Slf4j
@RestController
@RequestMapping("/api/v1/webhooks/payments")
@RequiredArgsConstructor
public class PaymentWebhookController {
    private final SubscriptionService service;
    private final SubscriptionPaymentRepository payments;

    @Value("${revcheck.payments.razorpay.secret:}")
    private String razorpaySecret;
    @Value("${revcheck.payments.stripe.secret:}")
    private String stripeSecret;

    @PostMapping("/razorpay")
    public ResponseEntity<ApiResponse<Void>> razorpay(
            @RequestHeader(value = "X-Razorpay-Signature", required = false) String signature, @RequestBody String raw) {
        if (razorpaySecret == null || razorpaySecret.isBlank()) throw ApiException.forbidden("Razorpay is not configured.");
        if (!matches(hmac(razorpaySecret, raw), signature)) throw ApiException.badRequest("Invalid webhook signature.");
        try {
            var event = new com.fasterxml.jackson.databind.ObjectMapper().readTree(raw);
            String type = event.path("event").asText();
            if (!"payment_link.paid".equals(type) && !"payment.captured".equals(type)) return ResponseEntity.ok(ApiResponse.ok(null));
            var payload = event.path("payload");
            var payment = payload.path("payment").path("entity");
            var link = payload.path("payment_link").path("entity");
            String reference = "payment_link.paid".equals(type) ? link.path("reference_id").asText()
                    : payment.path("notes").path("billingRecordId").asText();
            UUID id = resolveBillingId(reference);
            if (id == null) return ResponseEntity.ok(ApiResponse.ok(null));
            if (!"captured".equals(payment.path("status").asText()) || !payment.path("amount").isIntegralNumber())
                throw ApiException.badRequest("Expected a captured payment.");
            String paymentId = payment.path("id").asText();
            service.recordPayment(id, "RAZORPAY", paymentId, payment.path("amount").decimalValue().movePointLeft(2),
                    payment.path("currency").asText(), "rzp-" + paymentId, true);
        } catch (java.io.IOException e) { throw ApiException.badRequest("Invalid payment payload."); }
        return ResponseEntity.ok(ApiResponse.ok(null));
    }

    private static boolean matches(String expected, String received) {
        return received != null && java.security.MessageDigest.isEqual(expected.getBytes(StandardCharsets.US_ASCII),
                received.getBytes(StandardCharsets.US_ASCII));
    }

    @PostMapping("/stripe")
    public ResponseEntity<ApiResponse<Void>> stripe(@RequestHeader(value = "Stripe-Signature", required = false) String signature, @RequestBody String raw) {
        if (stripeSecret == null || stripeSecret.isBlank()) throw ApiException.forbidden("Stripe is not configured on this deployment.");
        if (signature == null) throw ApiException.badRequest("Missing Stripe-Signature header.");
        String t = null, v1 = null;
        for (String part : signature.split(",")) {
            String[] kv = part.split("=", 2);
            if (kv.length == 2 && "t".equals(kv[0])) t = kv[1];
            if (kv.length == 2 && "v1".equals(kv[0])) v1 = kv[1];
        }
        long timestamp;
        try { timestamp = Long.parseLong(t); } catch (NumberFormatException ex) { throw ApiException.badRequest("Invalid timestamp."); }
        long now = java.time.Instant.now().getEpochSecond();
        boolean verified = timestamp >= now - 300 && timestamp <= now + 300 && matches(hmac(stripeSecret, t + "." + raw), v1);
        if (!verified) throw ApiException.badRequest("Invalid Stripe signature.");
        try {
            Map<String, Object> event = new com.fasterxml.jackson.databind.ObjectMapper().readValue(raw, Map.class);
            Map<String, Object> data = cast(event.get("data"));
            Map<String, Object> obj = cast(data.get("object"));
            if (!"invoice.paid".equalsIgnoreCase(str(event, "type")) && !"checkout.session.completed".equalsIgnoreCase(str(event, "type"))) return ResponseEntity.ok(ApiResponse.ok(null));
            if ("checkout.session.completed".equals(str(event, "type")) && !"paid".equals(str(obj, "payment_status")))
                return ResponseEntity.ok(ApiResponse.ok(null));
            String billingId = str(obj, "metadata", "billingRecordId");
            if (billingId == null) billingId = str(obj, "client_reference_id");
            if (billingId == null) return ResponseEntity.ok(ApiResponse.ok(null));
            long amountCents = Long.parseLong(String.valueOf(obj.getOrDefault("amount_paid", obj.getOrDefault("amount_total", 0))));
            service.recordPayment(UUID.fromString(billingId), "STRIPE", str(obj, "id"), java.math.BigDecimal.valueOf(amountCents, 2), String.valueOf(obj.getOrDefault("currency", "")).toUpperCase(), "stripe-" + str(event, "id"), true);
        } catch (Exception e) {
            throw ApiException.badRequest("Unparseable Stripe event.");
        }
        return ResponseEntity.ok(ApiResponse.ok(null));
    }

    @SuppressWarnings("unchecked") private static Map<String, Object> cast(Object o) { return o instanceof Map ? (Map<String, Object>) o : Map.of(); }

    @SuppressWarnings("unchecked")
    private static String str(Map<String, Object> m, String... path) {
        Object cur = m;
        for (String p : path) { if (!(cur instanceof Map)) return null; cur = ((Map<String, Object>) cur).get(p); }
        return cur == null ? null : String.valueOf(cur);
    }

    private static String hmac(String secret, String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    private UUID resolveBillingId(String id) {
        try { return id == null ? null : UUID.fromString(id); } catch (IllegalArgumentException e) { return null; }
    }
}
