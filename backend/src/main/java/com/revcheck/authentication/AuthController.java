package com.revcheck.authentication;

import com.revcheck.common.api.ApiResponse;
import com.revcheck.organization.NotificationService;
import com.revcheck.security.UserPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService auth;
    private final NotificationService notifications;

    public record RegisterRequest(@NotBlank String name, @Email @NotBlank String email, @NotBlank String password,
                                  @NotBlank String companyName, String industry, String country, String currency) {}
    public record LoginRequest(@Email @NotBlank String email, @NotBlank String password, String mfaCode, String mfaToken) {}
    public record RefreshRequest(@NotBlank String refreshToken) {}
    public record ResetRequest(@NotBlank String token, @NotBlank String newPassword) {}
    public record ForgotRequest(@Email @NotBlank String email) {}
    public record VerifyRequest(@NotBlank String token) {}
    public record MfaCodeRequest(@NotBlank String code) {}
    public record SwitchRequest(@NotNull UUID organizationId) {}
    public record ChangePasswordRequest(@NotBlank String currentPassword, @NotBlank String newPassword) {}

    @PostMapping("/register")
    public ApiResponse<AuthDtos.AuthResponse> register(@Valid @RequestBody RegisterRequest req) {
        return ApiResponse.ok(auth.register(req.name(), req.email(), req.password(), req.companyName(), req.industry(), req.country(), req.currency()));
    }

    @PostMapping("/login")
    public ApiResponse<AuthDtos.LoginResponse> login(@Valid @RequestBody LoginRequest req, HttpServletRequest http) {
        return ApiResponse.ok(auth.login(req.email(), req.password(), req.mfaCode(), req.mfaToken(), device(http), ip(http)));
    }

    @PostMapping("/refresh")
    public ApiResponse<AuthDtos.AuthResponse> refresh(@Valid @RequestBody RefreshRequest req, HttpServletRequest http) {
        return ApiResponse.ok(auth.refresh(req.refreshToken(), device(http), ip(http)));
    }

    @PostMapping("/logout")
    public ApiResponse<Void> logout(@Valid @RequestBody RefreshRequest req) {
        auth.logout(req.refreshToken());
        return ApiResponse.ok(null);
    }

    @GetMapping("/me")
    public ApiResponse<AuthDtos.MeResponse> me() {
        return ApiResponse.ok(auth.me());
    }

    @PostMapping("/verify-email")
    public ApiResponse<Void> verifyEmail(@Valid @RequestBody VerifyRequest req) {
        auth.verifyEmail(req.token());
        return ApiResponse.ok(null);
    }

    @PostMapping("/resend-verification")
    public ApiResponse<Void> resendVerification(@Valid @RequestBody ForgotRequest req) {
        auth.resendVerification(req.email());
        return ApiResponse.ok(null);
    }

    @PostMapping("/forgot-password")
    public ApiResponse<Void> forgotPassword(@Valid @RequestBody ForgotRequest req) {
        auth.forgotPassword(req.email());
        return ApiResponse.ok(null);
    }

    @PostMapping("/reset-password")
    public ApiResponse<Void> resetPassword(@Valid @RequestBody ResetRequest req) {
        auth.resetPassword(req.token(), req.newPassword());
        return ApiResponse.ok(null);
    }

    @PostMapping("/change-password")
    public ApiResponse<Void> changePassword(@Valid @RequestBody ChangePasswordRequest req) {
        auth.changePassword(req.currentPassword(), req.newPassword());
        return ApiResponse.ok(null);
    }

    @PostMapping("/mfa/setup")
    public ApiResponse<Map<String, String>> mfaSetup() {
        return ApiResponse.ok(auth.mfaSetup());
    }

    @PostMapping("/mfa/confirm")
    public ApiResponse<Void> mfaConfirm(@Valid @RequestBody MfaCodeRequest req) {
        auth.mfaConfirm(req.code());
        return ApiResponse.ok(null);
    }

    @PostMapping("/mfa/disable")
    public ApiResponse<Void> mfaDisable(@Valid @RequestBody MfaCodeRequest req) {
        auth.mfaDisable(req.code());
        return ApiResponse.ok(null);
    }

    @PostMapping("/switch-organization")
    public ApiResponse<AuthDtos.AuthResponse> switchOrganization(@Valid @RequestBody SwitchRequest req, HttpServletRequest http) {
        return ApiResponse.ok(auth.switchOrganization(req.organizationId(), device(http), ip(http)));
    }

    @GetMapping("/sessions")
    public ApiResponse<List<AuthDtos.SessionView>> sessions() {
        return ApiResponse.list(auth.sessions());
    }

    @DeleteMapping("/sessions/{id}")
    public ApiResponse<Void> revokeSession(@PathVariable UUID id) {
        auth.revokeSession(id);
        return ApiResponse.ok(null);
    }

    @GetMapping("/unread-count")
    public ApiResponse<Map<String, Long>> unread() {
        return ApiResponse.ok(Map.of("count", notifications.unread(UserPrincipal.current().userId())));
    }

    private static String device(HttpServletRequest req) {
        return req.getHeader("User-Agent") == null ? "Unknown" : req.getHeader("User-Agent").substring(0, Math.min(250, req.getHeader("User-Agent").length()));
    }

    private static String ip(HttpServletRequest req) {
        String fwd = req.getHeader("X-Forwarded-For");
        return fwd != null ? fwd.split(",")[0].trim() : req.getRemoteAddr();
    }
}
