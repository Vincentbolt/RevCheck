package com.revcheck.subscription;

import com.revcheck.subscription.entity.Subscription;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SubscriptionRepository extends JpaRepository<Subscription, UUID> {
    Optional<Subscription> findByOrganizationId(UUID org);
    List<Subscription> findByStatus(String status);
    long countByPlanIdAndStatusIn(UUID planId, List<String> statuses);
}
