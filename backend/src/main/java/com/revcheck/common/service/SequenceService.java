package com.revcheck.common.service;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.LocalDate;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class SequenceService {
    private final JdbcTemplate jdbc;

    /** Atomically allocates the next number in an organization-scoped, per-year sequence (e.g. DISC-2026-000123). */
    @Transactional(propagation = Propagation.REQUIRED)
    public String next(UUID organizationId, String type) {
        String year = String.valueOf(LocalDate.now().getYear());
        Integer value = jdbc.queryForObject(
                "INSERT INTO number_sequences(organization_id, seq_type, period, last_value) VALUES (?,?,?,1) " +
                "ON CONFLICT (organization_id, seq_type, period) DO UPDATE SET last_value = number_sequences.last_value + 1 RETURNING last_value",
                Integer.class, organizationId, type, year);
        return type + "-" + year + "-" + String.format("%06d", value == null ? 1 : value);
    }

    private static final SecureRandom RANDOM = new SecureRandom();

    public static String randomToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public static String sha256(String value) {
        try {
            return java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(value.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
