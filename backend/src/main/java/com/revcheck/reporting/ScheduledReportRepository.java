package com.revcheck.reporting;

import com.revcheck.reporting.entity.ScheduledReport;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface ScheduledReportRepository extends JpaRepository<ScheduledReport, UUID> {
    List<ScheduledReport> findByOrganizationIdOrderByCreatedAtDesc(UUID org);
    List<ScheduledReport> findByNextRunAtBeforeOrderByNextRunAtAsc(Instant before);
}
