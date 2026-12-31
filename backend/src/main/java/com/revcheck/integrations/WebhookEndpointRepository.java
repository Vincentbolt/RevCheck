package com.revcheck.integrations;

import com.revcheck.integrations.entity.WebhookEndpoint;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface WebhookEndpointRepository extends JpaRepository<WebhookEndpoint, UUID> {
    List<WebhookEndpoint> findByOrganizationIdAndIsActiveTrue(UUID org);
    List<WebhookEndpoint> findByOrganizationIdOrderByCreatedAtDesc(UUID org);
}
