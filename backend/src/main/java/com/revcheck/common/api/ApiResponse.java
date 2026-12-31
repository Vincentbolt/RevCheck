package com.revcheck.common.api;

import org.springframework.data.domain.Page;

import java.time.Instant;
import java.util.List;

/**
 * Standard API envelope consumed by the frontend client: { success, data, meta, error }.
 */
public record ApiResponse<T>(boolean success, T data, Meta meta, ApiErrorBody error, Instant timestamp) {

    public record Meta(int page, int pageSize, long total, int totalPages) {
        public static Meta of(Page<?> p) {
            return new Meta(p.getNumber() + 1, p.getSize(), p.getTotalElements(), p.getTotalPages());
        }
    }

    public record ApiErrorBody(String code, String message, Object details) {}

    public static <T> ApiResponse<T> ok(T data) {
        return new ApiResponse<>(true, data, null, null, Instant.now());
    }

    public static <T> ApiResponse<T> ok(T data, Meta meta) {
        return new ApiResponse<>(true, data, meta, null, Instant.now());
    }

    public static <T> ApiResponse<List<T>> page(Page<T> p) {
        return ok(p.getContent(), Meta.of(p));
    }

    public static <T> ApiResponse<List<T>> list(List<T> items) {
        return ok(items, new Meta(1, items.size(), items.size(), 1));
    }

    public static <T> ApiResponse<T> error(String code, String message, Object details) {
        return new ApiResponse<>(false, null, null, new ApiErrorBody(code, message, details), Instant.now());
    }
}
