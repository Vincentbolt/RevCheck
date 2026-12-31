package com.revcheck.common.exception;

import org.springframework.http.HttpStatus;

/** Domain error carrying an HTTP status, a stable machine code and optional details. */
public class ApiException extends RuntimeException {
    private final HttpStatus status;
    private final String code;
    private final transient Object details;

    public ApiException(HttpStatus status, String code, String message) {
        this(status, code, message, null);
    }

    public ApiException(HttpStatus status, String code, String message, Object details) {
        super(message);
        this.status = status;
        this.code = code;
        this.details = details;
    }

    public HttpStatus status() { return status; }
    public String code() { return code; }
    public Object details() { return details; }

    public static ApiException badRequest(String message) { return new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", message); }
    public static ApiException badRequest(String message, Object details) { return new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", message, details); }
    public static ApiException notFound(String what) { return new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", what + " not found"); }
    public static ApiException forbidden(String message) { return new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", message); }
    public static ApiException conflict(String code, String message) { return new ApiException(HttpStatus.CONFLICT, code, message); }
    public static ApiException limitExceeded(String message) { return new ApiException(HttpStatus.PAYMENT_REQUIRED, "PLAN_LIMIT_EXCEEDED", message); }
}
