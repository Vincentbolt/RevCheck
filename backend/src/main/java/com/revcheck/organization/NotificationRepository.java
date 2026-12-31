package com.revcheck.organization;

import com.revcheck.organization.entity.Notification;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface NotificationRepository extends JpaRepository<Notification, UUID> {
    long countByUserIdAndReadAtIsNull(UUID userId);
    Page<Notification> findByUserIdOrderByCreatedAtDesc(UUID userId, Pageable pageable);
    List<Notification> findByUserIdAndReadAtIsNull(UUID userId);
    long deleteByUserIdAndReadAtIsNotNull(UUID userId);
}
