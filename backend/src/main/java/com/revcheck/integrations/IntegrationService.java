package com.revcheck.integrations;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.revcheck.common.exception.ApiException;
import com.revcheck.integrations.entity.*;
import com.revcheck.organization.AuditService;
import com.revcheck.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;

import java.net.URI;
import java.time.Instant;
import java.util.*;

/** Integration configuration plus a generic REST import connector with field mapping and duplicate prevention. */
@Service
@RequiredArgsConstructor
public class IntegrationService {
    private final IntegrationRepository integrations;
    private final WebhookEndpointRepository endpoints;
    private final WebhookDeliveryRepository deliveries;
    private final SyncRecordRepository syncs;
    private final WebhookDispatcher dispatcher;
    private final com.revcheck.customer.CustomerRepository customers;
    private final com.revcheck.product.ProductRepository products;
    private final AuditService audit;
    private final ObjectMapper json;

    public record IntegrationRequest(@jakarta.validation.constraints.NotBlank String type, @jakarta.validation.constraints.NotBlank String name, JsonNode config) {}
    public record WebhookRequest(@jakarta.validation.constraints.NotBlank String url, List<String> events) {}
    public record SyncRequest(String entityType, String url, String recordPath, String idField, Map<String, String> fieldMap, String apiKey, Boolean active) {}

    private static final Set<String> TYPES = Set.of("WEBHOOK", "REST_IMPORT", "ODOO", "ERPNEXT", "OUTLOOK", "GMAIL", "ZOHO", "TALLY", "MRPEASY", "SAP", "NETSUITE", "D365");

    @Transactional(readOnly = true)
    public List<Integration> list() { return integrations.findByOrganizationIdOrderByCreatedAtDesc(UserPrincipal.current().organizationId()); }

    @Transactional
    public Integration save(IntegrationRequest r) {
        if (!TYPES.contains(r.type().toUpperCase())) throw ApiException.badRequest("Unknown integration type.");
        Integration i = new Integration();
        i.setType(r.type().toUpperCase());
        i.setName(r.name().trim());
        i.setConfig(maskedCopy(r.config()));
        i.setStatus("CONFIGURED");
        audit.log("INTEGRATION_CONFIGURED", "Integration", null, i.getName(), null, null);
        return integrations.save(i);
    }

    @Transactional
    public void delete(UUID id) { integrations.findById(id).ifPresent(integrations::delete); }

    /** Secrets never leave the server in plain text. */
    private JsonNode maskedCopy(JsonNode c) {
        if (c == null) return json.createObjectNode();
        var copy = c.deepCopy();
        copy.fieldNames().forEachRemaining(f -> { if (f.toLowerCase().contains("key") || f.toLowerCase().contains("secret") || f.toLowerCase().contains("password") || f.toLowerCase().contains("token")) ((com.fasterxml.jackson.databind.node.ObjectNode) copy).put(f, "••••••••"); });
        return copy;
    }

    // ── Webhooks ────────────────────────────────────────────────────────
    @Transactional(readOnly = true)
    public List<Map<String, Object>> webhooks() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (WebhookEndpoint e : endpoints.findByOrganizationIdOrderByCreatedAtDesc(UserPrincipal.current().organizationId())) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", e.getId()); m.put("url", e.getUrl()); m.put("events", e.getEvents()); m.put("isActive", e.isActive());
            m.put("secretPreview", e.getSecret().substring(0, 4) + "••••"); m.put("createdAt", e.getCreatedAt());
            out.add(m);
        }
        return out;
    }

    @Transactional
    public Map<String, Object> createWebhook(String url, List<String> events) {
        if (url == null || !url.startsWith("https://") && !url.startsWith("http://")) throw ApiException.badRequest("Webhook URL must start with http(s)://");
        try { URI.create(url).toURL(); } catch (Exception e) { throw ApiException.badRequest("Webhook URL is not valid."); }
        WebhookEndpoint w = new WebhookEndpoint();
        w.setUrl(url.trim());
        w.setSecret(UUID.randomUUID().toString().replace("-", ""));
        w.setEvents(json.valueToTree(events == null || events.isEmpty() ? List.of("*") : events));
        endpoints.save(w);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("id", w.getId()); out.put("secret", w.getSecret()); out.put("note", "Store this signing secret now; it is not shown again.");
        return out;
    }

    @Transactional
    public void toggleWebhook(UUID id, boolean active) {
        WebhookEndpoint w = endpoints.findById(id).orElseThrow(() -> ApiException.notFound("Webhook"));
        w.setActive(active);
    }

    @Transactional
    public void deleteWebhook(UUID id) { endpoints.deleteById(id); }

    @Transactional
    public int testWebhook(UUID id) {
        WebhookEndpoint w = endpoints.findById(id).orElseThrow(() -> ApiException.notFound("Webhook"));
        int n = dispatcher.publish(w.getOrganizationId(), "ping", Map.of("message", "RevCheck webhook test", "at", Instant.now().toString()));
        deliveries.findByStatusAndNextRetryAtBeforeOrderByCreatedAtAsc("PENDING", Instant.now().plusSeconds(1)).forEach(d -> dispatcher.deliver(d.getId()));
        return n;
    }

    @Transactional(readOnly = true)
    public List<WebhookDelivery> deliveries() { return deliveries.findByOrganizationIdOrderByCreatedAtDesc(UserPrincipal.current().organizationId(), PageRequest.of(0, 50)); }

    // ── Generic REST import (Phase 1 integration path) ──────────────────
    /**
     * Pulls JSON from a REST endpoint and creates/updates customers or products using a field map
     * ( RevCheck field → JSON path ). Duplicate prevention: customers by code/name, products by code.
     * Presets for Odoo/ERPNext field names are provided in the UI; they have not been tested against live systems.
     */
    @Transactional
    public SyncRecord importRest(UUID integrationId, SyncRequest r) {
        Integration i = integrations.findById(integrationId).orElseThrow(() -> ApiException.notFound("Integration"));
        SyncRecord s = new SyncRecord();
        s.setIntegrationId(i.getId());
        s.setDirection("INBOUND");
        s.setEntityType(r.entityType() == null ? "CUSTOMERS" : r.entityType().toUpperCase());
        UUID org = UserPrincipal.current().organizationId();
        try {
            var request = RestClient.create().get().uri(URI.create(r.url()));
            if (r.apiKey() != null && !r.apiKey().isBlank()) request = request.header("Authorization", "Bearer " + r.apiKey());
            JsonNode root = request.retrieve().body(JsonNode.class);
            JsonNode records = r.recordPath() == null || r.recordPath().isBlank() ? root : at(root, r.recordPath());
            int n = 0;
            if (records != null && records.isArray()) {
                for (JsonNode rec : records) {
                    Map<String, String> f = new HashMap<>();
                    r.fieldMap().forEach((k, v) -> { JsonNode v1 = at(rec, v); f.put(k, v1 == null || v1.isNull() ? null : v1.asText()); });
                    if ("PRODUCTS".equals(s.getEntityType())) {
                        String code = f.get("code");
                        if (code == null || code.isBlank()) continue;
                        var p = products.findByOrganizationIdAndCodeIgnoreCase(org, code).orElseGet(com.revcheck.product.entity.Product::new);
                        boolean isNew = p.getId() == null;
                        p.setOrganizationId(org); p.setCode(code); p.setName(f.getOrDefault("name", code));
                        p.setCategory(f.get("category")); p.setUnit(f.getOrDefault("unit", "PCS"));
                        if (f.get("standardCost") != null) p.setStandardCost(new java.math.BigDecimal(f.get("standardCost")));
                        products.save(p); n++;
                    } else {
                        String name = f.get("name");
                        if (name == null || name.isBlank()) continue;
                        String code = f.get("code") == null || f.get("code").isBlank() ? "EXT-" + name.toUpperCase().replaceAll("[^A-Z0-9]", "").substring(0, Math.min(12, name.length())) : f.get("code");
                        var c = customers.findByOrganizationIdAndCodeIgnoreCase(org, code).orElseGet(com.revcheck.customer.entity.Customer::new);
                        c.setOrganizationId(org); c.setCode(code); c.setName(name); c.setEmail(f.get("email")); c.setPhone(f.get("phone")); c.setCurrency(f.getOrDefault("currency", "INR"));
                        customers.save(c); n++;
                    }
                }
            }
            s.setStatus("SUCCESS");
            s.setItemsProcessed(n);
            i.setStatus("CONNECTED");
            i.setLastSyncAt(Instant.now());
            integrations.save(i);
        } catch (Exception e) {
            s.setStatus("FAILED");
            s.setErrorMessage(e.getMessage() == null ? "Import failed" : e.getMessage().substring(0, Math.min(900, e.getMessage().length())));
        }
        syncs.save(s);
        return s;
    }

    private static JsonNode at(JsonNode root, String path) {
        JsonNode cur = root;
        for (String p : path.split("\\.")) { if (cur == null) return null; cur = cur.path(p); }
        return cur;
    }

    @Transactional(readOnly = true)
    public List<SyncRecord> syncs(UUID org) { return syncs.findByOrganizationIdOrderByCreatedAtDesc(org); }
}
