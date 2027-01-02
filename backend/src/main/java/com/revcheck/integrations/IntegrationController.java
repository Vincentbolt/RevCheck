package com.revcheck.integrations;

import com.revcheck.common.api.ApiResponse;
import com.revcheck.integrations.entity.*;
import com.revcheck.security.UserPrincipal;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/integrations")
@RequiredArgsConstructor
public class IntegrationController {
    private final IntegrationService service;

    @GetMapping
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:integrations:read')")
    public ApiResponse<List<Integration>> list() { return ApiResponse.list(service.list()); }

    @PostMapping
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:integrations:write')")
    public ApiResponse<Integration> save(@Valid @RequestBody IntegrationService.IntegrationRequest r) { return ApiResponse.ok(service.save(r)); }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:integrations:write')")
    public ApiResponse<Void> delete(@PathVariable UUID id) { service.delete(id); return ApiResponse.ok(null); }

    @GetMapping("/webhooks")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:integrations:read')")
    public ApiResponse<List<Map<String, Object>>> webhooks() { return ApiResponse.list(service.webhooks()); }

    @PostMapping("/webhooks")
    @PreAuthorize("(hasAuthority('perm:*') or hasAuthority('perm:integrations:write')) and @usageService.allowed('WEBHOOKS')")
    public ApiResponse<Map<String, Object>> createWebhook(@Valid @RequestBody IntegrationService.WebhookRequest r) { return ApiResponse.ok(service.createWebhook(r.url(), r.events())); }

    @PostMapping("/webhooks/{id}/toggle")
    @PreAuthorize("(hasAuthority('perm:*') or hasAuthority('perm:integrations:write')) and @usageService.allowed('WEBHOOKS')")
    public ApiResponse<Void> toggle(@PathVariable UUID id, @RequestBody Map<String, Boolean> b) { service.toggleWebhook(id, Boolean.TRUE.equals(b.get("active"))); return ApiResponse.ok(null); }

    @PostMapping("/webhooks/{id}/test")
    @PreAuthorize("(hasAuthority('perm:*') or hasAuthority('perm:integrations:write')) and @usageService.allowed('WEBHOOKS')")
    public ApiResponse<Map<String, Object>> test(@PathVariable UUID id) { return ApiResponse.ok(Map.of("queued", service.testWebhook(id))); }

    @DeleteMapping("/webhooks/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:integrations:write')")
    public ApiResponse<Void> deleteWebhook(@PathVariable UUID id) { service.deleteWebhook(id); return ApiResponse.ok(null); }

    @GetMapping("/webhooks/deliveries")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:integrations:read')")
    public ApiResponse<List<WebhookDelivery>> deliveries() { return ApiResponse.list(service.deliveries()); }

    @PostMapping("/{id}/import")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:integrations:write')")
    public ApiResponse<SyncRecord> importRest(@PathVariable UUID id, @RequestBody IntegrationService.SyncRequest r) { return ApiResponse.ok(service.importRest(id, r)); }

    @GetMapping("/sync-records")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:integrations:read')")
    public ApiResponse<List<SyncRecord>> syncs() { return ApiResponse.list(service.syncs(UserPrincipal.current().organizationId())); }
}
