package com.revcheck.subscription;

import com.revcheck.subscription.entity.UsageCounter;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface UsageCounterRepository extends JpaRepository<UsageCounter, UUID> {
    Optional<UsageCounter> findByOrganizationIdAndPeriodAndMetric(UUID org, String period, String metric);
}
