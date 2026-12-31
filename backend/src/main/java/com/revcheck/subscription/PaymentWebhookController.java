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

/**
 * Payment gateway webhooks. Signatures are verified (Razorpay: HMAC-SHA256 of order|payment|signature;
 * Stripe: HMAC-SHA256 of "t=...,v1=..." payload) before any record is marked paid; processing is idempotent.
 * Gateway credentials are not available in the build environment, so these endpoints are implemented per the
 * public webhook specifications but have not been exercised against live gateways.
 */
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
    public ResponseEntity<ApiResponse<Void>> razorpay(@RequestBody Map<String, Object> body) {
        if (razorpaySecret == null || razorpaySecret.isBlank()) throw ApiException.forbidden("Razorpay is not configured on this deployment.");
        Map<String, Object> payload = cast(body.get("payload"));
        Map<String, Object> payment = cast(payload.get("payment"));
        Map<String, Object> order = cast(payload.get("order"));
        String expected = hmac(razorpaySecret, str(order, "id") + "|" + str(payment, "id") + "|" + str(body, "attributes", "signature"));
        String provided = str(body, "attributes", "signature");
        boolean verified = expected != null && expected.equalsIgnoreCase(provided);
        if (!verified) { log.warn("Razorpay webhook signature mismatch"); throw ApiException.badRequest("Invalid webhook signature."); }
        UUID billingId = resolveBillingId(str(order, "notes", "billingRecordId"));
        if (billingId == null) return ResponseEntity.ok(ApiResponse.ok(null));
        service.recordPayment(billingId, "RAZORPAY", str(payment, "id"), java.math.BigDecimal.valueOf(Double.parseDouble(str(payment, "amount")) / 100.0), str(payment, "currency"), "rzp-" + str(payment, "id"), true);
        return ResponseEntity.ok(ApiResponse.ok(null));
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
        boolean verified = t != null && v1 != null && v1.equalsIgnoreCase(hmac(stripeSecret, t + "." + raw));
        if (!verified) throw ApiException.badRequest("Invalid Stripe signature.");
        try {
            Map<String, Object> event = new com.fasterxml.jackson.databind.ObjectMapper().readValue(raw, Map.class);
            Map<String, Object> data = cast(event.get("data"));
            Map<String, Object> obj = cast(data.get("object"));
            if (!"invoice.paid".equalsIgnoreCase(str(event, "type")) && !"checkout.session.completed".equalsIgnoreCase(str(event, "type"))) return ResponseEntity.ok(ApiResponse.ok(null));
            String billingId = str(obj, "metadata", "billingRecordId");
            if (billingId == null) billingId = str(obj, "client_reference_id");
            if (billingId == null) return ResponseEntity.ok(ApiResponse.ok(null));
            long amountCents = Long.parseLong(String.valueOf(obj.getOrDefault("amount_paid", obj.getOrDefault("amount_total", 0))));
            service.recordPayment(UUID.fromString(billingId), "STRIPE", str(obj, "id"), java.math.BigDecimal.valueOf(amountCents / 100.0), String.valueOf(obj.getOrDefault("currency", "usd")).toUpperCase(), "stripe-" + str(event, "id"), true);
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
