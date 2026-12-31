package com.revcheck.security;

import com.revcheck.common.exception.ApiException;

import java.util.List;

/** Password and input policy checks shared by registration, invitation acceptance and resets. */
public final class PasswordPolicy {
    public static final int MIN_LENGTH = 10;

    private PasswordPolicy() {}

    public static void validate(String password) {
        if (password == null || password.length() < MIN_LENGTH) {
            throw ApiException.badRequest("Password must be at least " + MIN_LENGTH + " characters.");
        }
        boolean hasLetter = password.chars().anyMatch(Character::isLetter);
        boolean hasDigit = password.chars().anyMatch(Character::isDigit);
        if (!hasLetter || !hasDigit) {
            throw ApiException.badRequest("Password must contain at least one letter and one number.");
        }
        String lower = password.toLowerCase();
        List<String> common = List.of("password", "qwerty", "12345678", "revcheck", "letmein", "iloveyou");
        if (common.stream().anyMatch(lower::contains)) {
            throw ApiException.badRequest("Password is too predictable. Choose a less common phrase.");
        }
    }

    public static String normalizeEmail(String email) {
        if (email == null) throw ApiException.badRequest("Email is required.");
        String e = email.trim().toLowerCase();
        if (!e.matches("^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(\\.[a-z0-9-]+)+$")) {
            throw ApiException.badRequest("Please enter a valid email address.");
        }
        return e;
    }
}
