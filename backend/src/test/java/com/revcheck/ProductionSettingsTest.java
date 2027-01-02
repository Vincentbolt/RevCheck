package com.revcheck;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import static org.junit.jupiter.api.Assertions.*;

class ProductionSettingsTest {
    @Test void preserveLocalSettings() { ProductionSettings.validate(new MockEnvironment()); }

    @Test void renderNeedsExplicitProfile() {
        var env = new MockEnvironment().withProperty("RENDER","true");
        assertThrows(IllegalStateException.class, () -> ProductionSettings.validate(env));
    }

    @Test void rejectUnsafeOverrides() {
        var env = new MockEnvironment();
        env.setActiveProfiles("prod");
        for (String key : "revcheck.demo.seed revcheck.demo.generate-samples revcheck.security.dev-endpoints-enabled revcheck.payments.dev-mode revcheck.monitoring.expose-prometheus".split(" "))
            env.setProperty(key,"false");
        for (String key : "DB_USERNAME S3_BUCKET S3_ACCESS_KEY S3_SECRET_KEY EMAIL_FROM SALES_INBOX RESEND_API_KEY spring.datasource.password".split(" "))
            env.setProperty(key, "fixture");
        env.withProperty("revcheck.security.require-verification","true")
           .withProperty("revcheck.security.jwt-secret", java.util.UUID.randomUUID().toString().repeat(2))
           .withProperty("revcheck.app.base-url","https://demo.example.invalid")
           .withProperty("revcheck.cors.allowed-origins","https://demo.example.invalid")
           .withProperty("revcheck.storage.type","s3")
           .withProperty("revcheck.storage.endpoint","https://objects.example.invalid")
           .withProperty("revcheck.email.mode","resend")
           .withProperty("spring.datasource.url","jdbc:postgresql://example.invalid/db?sslmode=verify-full");
        ProductionSettings.validate(env);
        for (String key : "revcheck.demo.seed revcheck.storage.type revcheck.security.jwt-secret revcheck.cors.allowed-origins RESEND_API_KEY spring.datasource.url".split(" ")) {
            String original = env.getProperty(key);
            env.setProperty(key,"");
            assertThrows(IllegalStateException.class, () -> ProductionSettings.validate(env), key);
            env.setProperty(key,original);
        }
    }
}
