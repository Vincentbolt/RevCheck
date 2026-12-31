package com.revcheck.integrations;

import com.revcheck.integrations.entity.Integration;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface IntegrationRepository extends JpaRepository<Integration, UUID> {
    List<Integration> findByOrganizationIdOrderByCreatedAtDesc(UUID org);
}
