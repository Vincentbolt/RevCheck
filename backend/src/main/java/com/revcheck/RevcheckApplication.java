package com.revcheck;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * RevCheck — manufacturing order intelligence, change management and profit protection.
 * Modular monolith: each top-level package is a bounded context with its own entities,
 * repositories, services and REST controllers.
 */
@org.springframework.data.jpa.repository.config.EnableJpaRepositories(repositoryBaseClass = com.revcheck.common.context.TenantAwareRepositoryImpl.class)
@SpringBootApplication
@EnableAsync
@EnableScheduling
public class RevcheckApplication {
    public static void main(String[] args) {
        var app = new SpringApplication(RevcheckApplication.class);
        app.addInitializers(ctx -> {
            var env = ctx.getEnvironment();
            // Spring maps SERVER_PORT directly to server.port, even above a YAML placeholder.
            String port = env.getProperty("PORT");
            if (port != null && !port.isBlank()) {
                env.getPropertySources().addFirst(new org.springframework.core.env.MapPropertySource(
                        "hostingPort", java.util.Map.of("server.port", port)));
            }
            ProductionSettings.validate(env);
        });
        app.run(args);
    }
}
