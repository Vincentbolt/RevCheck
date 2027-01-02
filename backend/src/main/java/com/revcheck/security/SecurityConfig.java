package com.revcheck.security;

import com.revcheck.common.api.ApiResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.io.IOException;
import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
@RequiredArgsConstructor
public class SecurityConfig {
    /** Prometheus scraping is anonymous only when revcheck.monitoring.expose-prometheus=true (default false). */
    @org.springframework.beans.factory.annotation.Value("${revcheck.monitoring.expose-prometheus:false}")
    private boolean exposePrometheus;

    @Value("${revcheck.private-demo:false}")
    private boolean privateDemo;

    private String[] publicEndpoints() {
        List<String> endpoints = new java.util.ArrayList<>(List.of("/api/v1/auth/**", "/actuator/health", "/actuator/info", "/error"));
        if (exposePrometheus) endpoints.add("/actuator/prometheus");
        return endpoints.toArray(new String[0]);
    }


    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final RateLimitFilter rateLimitFilter;
    private final ObjectMapper objectMapper;

    @Value("${revcheck.cors.allowed-origins:http://localhost:5173,http://127.0.0.1:5173}")
    private String allowedOrigins;

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http.csrf(csrf -> csrf.disable())
            .cors(cors -> cors.configurationSource(corsConfigurationSource()))
            .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .headers(h -> h.frameOptions(f -> f.sameOrigin()))
            .authorizeHttpRequests(auth -> {
                if (privateDemo) {
                    auth.requestMatchers("/api/v1/auth/register", "/api/v1/auth/forgot-password", "/api/v1/auth/reset-password",
                            "/api/v1/auth/resend-verification", "/api/v1/auth/verify-email", "/api/v1/public/**",
                            "/api/v1/webhooks/**", "/api/v1/platform/**").denyAll();
                    auth.requestMatchers(HttpMethod.GET, "/", "/index.html", "/assets/**", "/favicon.svg",
                            "/grain.svg", "/tally-invoice.csv", "/login", "/dashboard", "/workspace").permitAll();
                }
                auth.requestMatchers(HttpMethod.POST, "/api/v1/invitations/accept", "/api/v1/buyer-review/view", "/api/v1/buyer-review/respond",
                        "/api/v1/public/sales-requests").permitAll()
                .requestMatchers(publicEndpoints()).permitAll()
                .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                .requestMatchers("/api/v1/webhooks/payments/**").permitAll()
                .requestMatchers("/api/v1/platform/**").hasRole("PLATFORM_ADMIN")
                .anyRequest().hasRole("ORG_MEMBER");
            })
            .exceptionHandling(eh -> eh
                .authenticationEntryPoint((req, res, ex) -> writeError(res, HttpServletResponse.SC_UNAUTHORIZED, "UNAUTHORIZED", "Please sign in to continue."))
                .accessDeniedHandler((req, res, ex) -> writeError(res, HttpServletResponse.SC_FORBIDDEN, "FORBIDDEN", "Your role does not include the permission required for this action.")))
            .addFilterBefore(rateLimitFilter, UsernamePasswordAuthenticationFilter.class)
            .addFilterAfter(jwtAuthenticationFilter, RateLimitFilter.class);
        return http.build();
    }

    private void writeError(HttpServletResponse res, int status, String code, String message) throws IOException {
        res.setStatus(status);
        res.setContentType(MediaType.APPLICATION_JSON_VALUE);
        objectMapper.writeValue(res.getWriter(), ApiResponse.error(code, message, null));
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration cfg = new CorsConfiguration();
        cfg.setAllowedOrigins(List.of(allowedOrigins.split("\\s*,\\s*")));
        cfg.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        cfg.setAllowedHeaders(List.of("*"));
        cfg.setExposedHeaders(List.of("Content-Disposition"));
        cfg.setAllowCredentials(true);
        UrlBasedCorsConfigurationSource src = new UrlBasedCorsConfigurationSource();
        src.registerCorsConfiguration("/api/**", cfg);
        return src;
    }
}
