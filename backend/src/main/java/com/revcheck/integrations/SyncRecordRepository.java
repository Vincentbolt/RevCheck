package com.revcheck.integrations;

import com.revcheck.integrations.entity.SyncRecord;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface SyncRecordRepository extends JpaRepository<SyncRecord, UUID> {
    List<SyncRecord> findByIntegrationIdOrderByCreatedAtDesc(UUID integrationId, org.springframework.data.domain.Pageable pageable);
    List<SyncRecord> findByOrganizationIdOrderByCreatedAtDesc(UUID org);
}
