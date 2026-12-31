package com.revcheck.authentication;

import com.revcheck.authentication.entity.SessionEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SessionRepository extends JpaRepository<SessionEntity, UUID> {
    Optional<SessionEntity> findByRefreshTokenHash(String hash);
    List<SessionEntity> findByUserIdOrderByLastUsedAtDesc(UUID userId);
    void deleteByUserId(UUID userId);
}
