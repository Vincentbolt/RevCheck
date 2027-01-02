package com.revcheck;

import com.revcheck.security.PasswordPolicy;
import org.springframework.core.env.Environment;
import java.net.URI;
import java.util.List;

/** Runs before Flyway and before the HTTP listener opens. Never log secret values. */
final class ProductionSettings {
    private ProductionSettings() {}

    static void validate(Environment env) {
        boolean prod = env.matchesProfiles("prod");
        if ("true".equalsIgnoreCase(env.getProperty("RENDER")) && !prod)
            throw new IllegalStateException("Render requires SPRING_PROFILES_ACTIVE=prod");
        if (!prod) return;

        for (String key : List.of("revcheck.demo.seed", "revcheck.demo.generate-samples",
                "revcheck.security.dev-endpoints-enabled", "revcheck.payments.dev-mode",
                "revcheck.monitoring.expose-prometheus"))
            require("false".equalsIgnoreCase(env.getProperty(key)), key);
        require("true".equalsIgnoreCase(env.getProperty("revcheck.security.require-verification")), "REQUIRE_EMAIL_VERIFICATION");
        String jwt = value(env, "revcheck.security.jwt-secret");
        require(jwt.length() >= 43 && !jwt.startsWith("dev-only") && jwt.chars().distinct().count() >= 12, "JWT_SECRET");
        String db = value(env, "spring.datasource.url");
        require(db.startsWith("jdbc:postgresql://") && db.matches(".*[?&]sslmode=verify-full(&.*)?"), "DB_URL (verified TLS)");
        require(!value(env, "spring.datasource.password").equals("postgres"), "DB_PASSWORD");
        value(env, "DB_USERNAME");
        String origin = value(env, "revcheck.app.base-url");
        require(origin.matches("https://[a-zA-Z0-9.-]+(:[0-9]+)?") && URI.create(origin).getHost() != null, "APP_BASE_URL");
        require(origin.equals(env.getProperty("revcheck.cors.allowed-origins")), "CORS_ALLOWED_ORIGINS");
        require("s3".equals(env.getProperty("revcheck.storage.type")), "STORAGE_TYPE");
        require(value(env, "revcheck.storage.endpoint").startsWith("https://"), "S3_ENDPOINT");
        for (String key : List.of("S3_BUCKET", "S3_ACCESS_KEY", "S3_SECRET_KEY")) value(env, key);
        if (env.getProperty("revcheck.private-demo", Boolean.class, false)) {
            require("disabled".equals(env.getProperty("revcheck.email.mode")), "EMAIL_MODE");
            require(!env.getProperty("revcheck.bootstrap.enabled", Boolean.class, false), "BOOTSTRAP_ADMIN");
            String owner = value(env, "DEMO_OWNER_EMAIL");
            require(owner.endsWith("@revcheck.invalid"), "DEMO_OWNER_EMAIL");
            String password = env.getProperty("DEMO_OWNER_PASSWORD", "");
            if (!password.isBlank()) {
                require(password.length() >= 20 && password.length() <= 64, "DEMO_OWNER_PASSWORD");
                PasswordPolicy.validate(password);
            }
            return;
        }
        value(env, "EMAIL_FROM");
        value(env, "SALES_INBOX");
        String mode = value(env, "revcheck.email.mode");
        if ("resend".equals(mode)) value(env, "RESEND_API_KEY");
        else {
            require("smtp".equals(mode) && env.getProperty("SMTP_STARTTLS", Boolean.class, false), "EMAIL_MODE / SMTP_STARTTLS");
            value(env, "SMTP_HOST");
        }
        if (env.getProperty("revcheck.bootstrap.enabled", Boolean.class, false)) {
            String email = value(env, "PLATFORM_ADMIN_EMAIL");
            require(email.matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+") && !email.endsWith(".demo"), "PLATFORM_ADMIN_EMAIL");
            String password = value(env, "PLATFORM_ADMIN_PASSWORD");
            require(password.length() >= 16 && password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length <= 72, "PLATFORM_ADMIN_PASSWORD");
            PasswordPolicy.validate(password);
        }
    }

    private static String value(Environment env, String key) {
        String val = env.getProperty(key, "");
        require(!val.isBlank() && !val.startsWith("<") && !val.startsWith("change-me"), key);
        return val;
    }

    private static void require(boolean valid, String key) {
        if (!valid) throw new IllegalStateException("Missing or unsafe production setting: " + key);
    }
}
