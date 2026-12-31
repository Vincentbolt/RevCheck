package com.revcheck.security;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;

/** RFC 6238 TOTP (30-second step, 6 digits, ±1 step tolerance) for multi-factor authentication. Self-contained Base32. */
public final class TotpService {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final String ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

    private TotpService() {}

    public static String generateSecret() {
        byte[] bytes = new byte[20];
        RANDOM.nextBytes(bytes);
        return Base32.encode(bytes);
    }

    public static String provisioningUri(String secret, String email, String issuer) {
        return "otpauth://totp/" + URLEncoder.encode(issuer + ":" + email, StandardCharsets.UTF_8)
                + "?secret=" + secret + "&issuer=" + URLEncoder.encode(issuer, StandardCharsets.UTF_8) + "&algorithm=SHA1&digits=6&period=30";
    }

    public static boolean verify(String secret, String code) {
        if (secret == null || code == null || !code.matches("\\d{6}")) return false;
        long counter = System.currentTimeMillis() / 1000 / 30;
        for (int offset = -1; offset <= 1; offset++) {
            if (constantTimeEquals(hotp(secret, counter + offset), code)) return true;
        }
        return false;
    }

    static String hotp(String secret, long counter) {
        try {
            byte[] key = Base32.decode(secret);
            Mac mac = Mac.getInstance("HmacSHA1");
            mac.init(new SecretKeySpec(key, "HmacSHA1"));
            byte[] msg = new byte[8];
            long c = counter;
            for (int i = 7; i >= 0; i--) { msg[i] = (byte) (c & 0xff); c >>= 8; }
            byte[] hash = mac.doFinal(msg);
            int offset = hash[hash.length - 1] & 0x0f;
            int binary = ((hash[offset] & 0x7f) << 24) | ((hash[offset + 1] & 0xff) << 16)
                    | ((hash[offset + 2] & 0xff) << 8) | (hash[offset + 3] & 0xff);
            return String.format("%06d", binary % 1_000_000);
        } catch (Exception ex) {
            throw new IllegalStateException("TOTP computation failed", ex);
        }
    }

    private static boolean constantTimeEquals(String a, String b) {
        if (a.length() != b.length()) return false;
        int result = 0;
        for (int i = 0; i < a.length(); i++) result |= a.charAt(i) ^ b.charAt(i);
        return result == 0;
    }

    /** Minimal RFC 4648 Base32 (no padding on encode; tolerant on decode). */
    static final class Base32 {
        private Base32() {}

        static String encode(byte[] data) {
            StringBuilder sb = new StringBuilder();
            int buffer = 0, bits = 0;
            for (byte b : data) {
                buffer = (buffer << 8) | (b & 0xff);
                bits += 8;
                while (bits >= 5) {
                    sb.append(ALPHABET.charAt((buffer >> (bits - 5)) & 0x1f));
                    bits -= 5;
                }
            }
            if (bits > 0) sb.append(ALPHABET.charAt((buffer << (5 - bits)) & 0x1f));
            return sb.toString();
        }

        static byte[] decode(String s) {
            String clean = s.replace("=", "").trim().toUpperCase();
            int outLen = clean.length() * 5 / 8;
            byte[] out = new byte[outLen];
            int buffer = 0, bits = 0, pos = 0;
            for (char ch : clean.toCharArray()) {
                int val = ALPHABET.indexOf(ch);
                if (val < 0) throw new IllegalArgumentException("Invalid Base32 character");
                buffer = (buffer << 5) | val;
                bits += 5;
                if (bits >= 8 && pos < outLen) {
                    out[pos++] = (byte) ((buffer >> (bits - 8)) & 0xff);
                    bits -= 8;
                }
            }
            return out;
        }
    }
}
