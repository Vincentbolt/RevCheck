package com.revcheck.subscription;

import com.revcheck.subscription.entity.SubscriptionPayment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SubscriptionPaymentRepository extends JpaRepository<SubscriptionPayment, UUID> {
    Optional<SubscriptionPayment> findByIdempotencyKey(String key);
    List<SubscriptionPayment> findByOrderByCreatedAtDesc(org.springframework.data.domain.Pageable pageable);
}
