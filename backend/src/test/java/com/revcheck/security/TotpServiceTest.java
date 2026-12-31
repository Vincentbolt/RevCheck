package com.revcheck.security;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** RFC 6238 / RFC 4226 test vectors for SHA-1 (secret "12345678901234567890" → Base32 GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ). */
class TotpServiceTest {
    private static final String SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

    @Test
    @DisplayName("HOTP matches RFC 4226 vectors (6 digits) with a 20-byte Base32 secret")
    void hotpVectors() {
        assertEquals("755224", TotpService.hotp(SECRET, 0));
        assertEquals("287082", TotpService.hotp(SECRET, 1));
        assertEquals("359152", TotpService.hotp(SECRET, 2));
        assertEquals("969429", TotpService.hotp(SECRET, 3));
    }

    @Test
    @DisplayName("Generated secrets are valid Base32 and verify the current code with a ±1 step window")
    void generatedSecretRoundTrip() {
        String secret = TotpService.generateSecret();
        assertTrue(secret.matches("[A-Z2-7]+"), "Base32 alphabet");
        String now = TotpService.hotp(secret, System.currentTimeMillis() / 1000 / 30);
        assertTrue(TotpService.verify(secret, now));
        assertFalse(TotpService.verify(secret, "000000".equals(now) ? "111111" : "000000"));
        assertFalse(TotpService.verify(secret, "12345"), "wrong length");
        assertFalse(TotpService.verify(null, now), "null secret");
    }

    @Test
    @DisplayName("Provisioning URI follows the otpauth scheme")
    void provisioningUri() {
        String uri = TotpService.provisioningUri(SECRET, "user@example.com", "RevCheck");
        assertTrue(uri.startsWith("otpauth://totp/RevCheck%3Auser%40example.com?secret=" + SECRET));
        assertTrue(uri.contains("issuer=RevCheck"));
        assertTrue(uri.contains("digits=6"));
    }
}
