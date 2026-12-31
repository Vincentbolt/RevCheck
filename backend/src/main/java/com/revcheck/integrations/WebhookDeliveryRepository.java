package com.revcheck.integrations;

import com.revcheck.integrations.entity.WebhookDelivery;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface WebhookDeliveryRepository extends JpaRepository<WebhookDelivery, UUID> {
    List<WebhookDelivery> findByStatusAndNextRetryAtBeforeOrderByCreatedAtAsc(String status, Instant before);
    List<WebhookDelivery> findByOrganizationIdOrderByCreatedAtDesc(UUID org, org.springframework.data.domain.Pageable pageable);
}
