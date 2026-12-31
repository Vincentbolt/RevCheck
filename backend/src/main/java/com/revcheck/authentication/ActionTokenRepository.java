package com.revcheck.authentication;

import com.revcheck.authentication.entity.ActionToken;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface ActionTokenRepository extends JpaRepository<ActionToken, UUID> {
    Optional<ActionToken> findByTokenHash(String hash);
    void deleteByUserIdAndPurpose(UUID userId, String purpose);
}
