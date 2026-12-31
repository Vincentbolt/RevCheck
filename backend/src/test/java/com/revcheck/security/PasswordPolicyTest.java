package com.revcheck.security;

import com.revcheck.common.exception.ApiException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class PasswordPolicyTest {

    @Test
    @DisplayName("Strong passphrases pass")
    void acceptsStrongPasswords() {
        assertDoesNotThrow(() -> PasswordPolicy.validate("Copper-Bolt-42-Works"));
        assertDoesNotThrow(() -> PasswordPolicy.validate("abcdefghij9"));
    }

    @Test
    @DisplayName("Short, one-sided and predictable passwords are rejected")
    void rejectsWeakPasswords() {
        assertThrows(ApiException.class, () -> PasswordPolicy.validate("Sh0rt"));
        assertThrows(ApiException.class, () -> PasswordPolicy.validate("OnlyLettersHere"));
        assertThrows(ApiException.class, () -> PasswordPolicy.validate("12345678901"));
        assertThrows(ApiException.class, () -> PasswordPolicy.validate("mypassword123"));
        assertThrows(ApiException.class, () -> PasswordPolicy.validate("RevCheck2026!"));
        assertThrows(ApiException.class, () -> PasswordPolicy.validate(null));
    }

    @Test
    @DisplayName("Emails are trimmed and lower-cased")
    void normalizesEmail() {
        assertEquals("owner@example.com", PasswordPolicy.normalizeEmail("  Owner@Example.COM "));
    }
}
