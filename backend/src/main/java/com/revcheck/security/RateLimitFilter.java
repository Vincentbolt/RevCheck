package com.revcheck.security;

import com.revcheck.common.api.ApiResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * In-memory sliding-window rate limiter (per IP + bucket). Replace with Redis-backed limiter
 * (revcheck.rate-limit.redis-enabled) when running multiple instances behind a load balancer.
 */
@Component
public class RateLimitFilter extends OncePerRequestFilter {

    public record Window(long windowSeconds, int maxRequests) {}

    private static final Map<String, Bucket> BUCKETS = new ConcurrentHashMap<>();
    private static final Map<String, Window> RULES = Map.of(
            "sales", new Window(600, 5),
            "auth", new Window(60, 20),
            "upload", new Window(60, 60),
            "default", new Window(60, 600)
    );

    private final ObjectMapper objectMapper;

    public RateLimitFilter(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String path = request.getRequestURI();
        // Session bootstrap and notification polling share the ordinary API quota.
        // Otherwise several colleagues behind one NAT can exhaust the login quota.
        boolean sessionRead = "GET".equals(request.getMethod())
                && (path.equals("/api/v1/auth/me") || path.equals("/api/v1/auth/unread-count"));
        String bucket = sessionRead ? "default" : path.startsWith("/api/v1/public/sales-requests") ? "sales" : path.startsWith("/api/v1/auth/") ? "auth" : path.contains("/documents") && "POST".equals(request.getMethod()) ? "upload" : "default";
        Window rule = RULES.get(bucket);
        String key = bucket + ":" + clientIp(request);
        if (!BUCKETS.compute(key, (k, b) -> b == null || b.expired() ? new Bucket(rule) : b).tryAcquire()) {
            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setHeader("Retry-After", String.valueOf(rule.windowSeconds()));
            objectMapper.writeValue(response.getWriter(), ApiResponse.error("RATE_LIMITED", "Too many requests. Please slow down and retry shortly.", Map.of("retryAfterSeconds", rule.windowSeconds())));
            return;
        }
        chain.doFilter(request, response);
    }

    @org.springframework.scheduling.annotation.Scheduled(fixedDelay = 600000)
    void clearInactiveBuckets() {
        BUCKETS.entrySet().removeIf(entry -> entry.getValue().expired());
    }

    private static String clientIp(HttpServletRequest req) {
        return req.getRemoteAddr();
    }

    private static final class Bucket {
        private final long windowMs;
        private final int max;
        private final AtomicInteger count = new AtomicInteger();
        private volatile long windowStart = System.currentTimeMillis();

        Bucket(Window w) { this.windowMs = w.windowSeconds() * 1000; this.max = w.maxRequests(); }

        boolean expired() { return System.currentTimeMillis() - windowStart > windowMs; }

        boolean tryAcquire() {
            long now = System.currentTimeMillis();
            if (now - windowStart > windowMs) {
                synchronized (this) {
                    if (now - windowStart > windowMs) { windowStart = now; count.set(0); }
                }
            }
            return count.incrementAndGet() <= max;
        }
    }
}
