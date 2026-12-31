package com.revcheck.subscription;

import com.revcheck.subscription.entity.Plan;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PlanRepository extends JpaRepository<Plan, UUID> {
    List<Plan> findByIsActiveTrueOrderBySortOrderAsc();
    Optional<Plan> findByCode(String code);
}
