package com.revcheck;

import com.revcheck.authentication.AuthService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@ConditionalOnProperty(name = "revcheck.private-demo", havingValue = "true")
class PrivateDemo {
    @Bean
    ApplicationRunner privateOwner(AuthService auth, @Value("${DEMO_OWNER_EMAIL}") String email,
                                   @Value("${DEMO_OWNER_PASSWORD:}") String password) {
        return args -> auth.provisionDemoOwner(email, password);
    }
}
