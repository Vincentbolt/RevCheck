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
        SpringApplication.run(RevcheckApplication.class, args);
    }
}
