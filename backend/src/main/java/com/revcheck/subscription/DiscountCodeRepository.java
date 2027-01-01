package com.revcheck.subscription;

import com.revcheck.subscription.entity.DiscountCode;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DiscountCodeRepository extends JpaRepository<DiscountCode, UUID> {
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    Optional<DiscountCode> findLockedByCodeIgnoreCase(String code);
    Optional<DiscountCode> findByCodeIgnoreCase(String code);
}
