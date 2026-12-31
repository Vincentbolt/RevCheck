package com.revcheck.authentication;

import com.revcheck.authentication.entity.*;
import com.revcheck.common.exception.ApiException;
import com.revcheck.common.service.SequenceService;
import com.revcheck.organization.AuditService;
import com.revcheck.organization.EmailService;
import com.revcheck.security.*;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Service
@RequiredArgsConstructor
public class AuthService {
    private static final int MAX_FAILED = 5;
    private static final int LOCK_MINUTES = 15;

    private final UserRepository users;
    private final OrganizationRepository organizations;
    private final MembershipRepository memberships;
    private final SessionRepository sessions;
    private final ActionTokenRepository tokens;
    private final AuthenticationEvents events;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final EmailService email;
    private final AuditService audit;
    private final com.revcheck.subscription.SubscriptionService subscriptions;

    @Value("${revcheck.app.base-url:http://localhost:5173}")
    private String baseUrl;
    @Value("${revcheck.security.dev-endpoints-enabled:false}")
    private boolean devEndpoints;
    @Value("${revcheck.security.require-verification:false}")
    private boolean requireVerification;

    /** Short-lived tokens for the second MFA step (single-instance; moved to Redis when scaling out). */
    private final Map<String, PreMfa> preMfa = new ConcurrentHashMap<>();
    private record PreMfa(UUID userId, Instant expiresAt) {}

    // ───────────────────────── Registration & verification ─────────────────────────

    @Transactional
    public AuthDtos.RegistrationResult register(String name, String emailRaw, String password, String companyName, String industry, String country, String currency) {
        return createOwner(name, emailRaw, password, companyName, industry, country, currency, false);
    }

    @Transactional
    public void provisionDemoOwner(String email, String password) {
        if (users.existsByEmailIgnoreCase(email)) return;
        if (password.isBlank() || users.count() != 0) throw new IllegalStateException("Private demo requires a dedicated database and initial owner password");
        createOwner("Demo Owner", email, password, "RevCheck Precision Works", "PRECISION_MANUFACTURING", "India", "INR", true);
    }

    private AuthDtos.RegistrationResult createOwner(String name, String emailRaw, String password, String companyName,
                                                   String industry, String country, String currency, boolean privateOwner) {
        String emailNorm = PasswordPolicy.normalizeEmail(emailRaw);
        PasswordPolicy.validate(password);
        if (users.existsByEmailIgnoreCase(emailNorm)) throw ApiException.conflict("EMAIL_IN_USE", "An account with this email already exists.");
        if (companyName == null || companyName.isBlank()) throw ApiException.badRequest("Company name is required.");

        Organization org = new Organization();
        org.setName(companyName.trim());
        org.setSlug(uniqueSlug(companyName));
        if (industry != null && !industry.isBlank()) org.setIndustry(industry.trim().toUpperCase(Locale.ROOT));
        org.setCountry(country);
        if (currency != null && currency.matches("[A-Za-z]{3}")) org.setCurrency(currency.toUpperCase(Locale.ROOT));
        org.setSettings(com.fasterxml.jackson.databind.json.JsonMapper.builder().build().createObjectNode());
        organizations.save(org);

        User user = new User();
        user.setName(name.trim());
        user.setEmail(emailNorm);
        user.setPasswordHash(encoder.encode(password));
        users.save(user);

        Membership m = new Membership();
        m.setUserId(user.getId());
        m.setOrganizationId(org.getId());
        m.setRole(Role.OWNER.name());
        m.setIsOwner(true);
        memberships.save(m);

        subscriptions.ensureTrial(org);
        if (privateOwner) {
            user.setEmailVerifiedAt(Instant.now());
            return new AuthDtos.PendingVerification(false);
        }
        sendVerification(user);
        events.record(user.getId(), emailNorm, "REGISTER", true, null, "org " + org.getSlug());
        audit.log("USER_REGISTERED", "User", user.getId(), user.getName(), null, null);
        if (requireVerification) return new AuthDtos.PendingVerification(true);
        return issue(user, org.getId(), Role.OWNER, "Registration", null);
    }

    private String uniqueSlug(String companyName) {
        String base = companyName.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("(^-|-$)", "");
        if (base.isBlank()) base = "organization";
        String slug = base;
        int i = 1;
        while (organizations.findBySlug(slug).isPresent()) slug = base + "-" + (++i);
        return slug;
    }

    private void sendVerification(User user) {
        tokens.deleteByUserIdAndPurpose(user.getId(), "VERIFY_EMAIL");
        String raw = SequenceService.randomToken();
        ActionToken t = new ActionToken();
        t.setUserId(user.getId());
        t.setEmail(user.getEmail());
        t.setPurpose("VERIFY_EMAIL");
        t.setTokenHash(SequenceService.sha256(raw));
        t.setExpiresAt(Instant.now().plus(24, ChronoUnit.HOURS));
        tokens.save(t);
        email.send(user.getEmail(), "Verify your RevCheck account",
                "Welcome to RevCheck.\n\nVerify your email address: " + baseUrl + "/verify-email?token=" + raw + "\n\nThis link expires in 24 hours.");
    }

    @Transactional
    public void verifyEmail(String token) {
        ActionToken t = resolve(token, "VERIFY_EMAIL");
        User user = users.findById(t.getUserId()).orElseThrow(() -> ApiException.notFound("User"));
        user.setEmailVerifiedAt(Instant.now());
        t.setUsedAt(Instant.now());
        events.record(user.getId(), user.getEmail(), "EMAIL_VERIFIED", true, null, null);
    }

    @Transactional
    public void resendVerification(String emailRaw) {
        users.findByEmailIgnoreCase(PasswordPolicy.normalizeEmail(emailRaw)).filter(u -> !u.isEmailVerified()).ifPresent(this::sendVerification);
    }

    // ───────────────────────── Login / MFA / refresh ─────────────────────────

    @Transactional
    public AuthDtos.LoginResponse login(String emailRaw, String password, String mfaCode, String mfaToken, String device, String ip) {
        if (mfaToken != null && !mfaToken.isBlank()) return new AuthDtos.LoginResponse(false, null, completeMfa(mfaToken, mfaCode, device, ip));
        String emailNorm = PasswordPolicy.normalizeEmail(emailRaw);
        Optional<User> found = users.findByEmailIgnoreCase(emailNorm);
        if (found.isEmpty()) {
            events.record(null, emailNorm, "LOGIN", false, ip, "unknown account");
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "Incorrect email or password.");
        }
        User user = found.get();
        if (user.getLockedUntil() != null && user.getLockedUntil().isAfter(Instant.now())) {
            events.record(user.getId(), emailNorm, "LOGIN", false, ip, "locked");
            throw new ApiException(HttpStatus.LOCKED, "ACCOUNT_LOCKED", "Too many failed attempts. Try again in " + LOCK_MINUTES + " minutes.");
        }
        if (!encoder.matches(password, user.getPasswordHash())) {
            events.failedPassword(user.getId(), emailNorm, ip, MAX_FAILED, LOCK_MINUTES);
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS", "Incorrect email or password.");
        }
        if (!user.isActive()) throw new ApiException(HttpStatus.FORBIDDEN, "ACCOUNT_INACTIVE", "This account is deactivated.");
        checkVerified(user);
        user.setFailedLoginCount(0);
        user.setLockedUntil(null);

        if (user.isMfaEnabled()) {
            if (mfaCode == null || mfaCode.isBlank()) {
                String pending = SequenceService.randomToken();
                preMfa.put(pending, new PreMfa(user.getId(), Instant.now().plus(5, ChronoUnit.MINUTES)));
                return new AuthDtos.LoginResponse(true, pending, null);
            }
            if (!TotpService.verify(user.getMfaSecret(), mfaCode)) {
                events.record(user.getId(), emailNorm, "MFA_FAILED", false, ip, null);
                throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_MFA", "The authentication code is incorrect.");
            }
            return new AuthDtos.LoginResponse(false, null, issuePrimary(user, device, ip));
        }
        return new AuthDtos.LoginResponse(false, null, issuePrimary(user, device, ip));
    }

    private AuthDtos.AuthResponse completeMfa(String mfaToken, String code, String device, String ip) {
        PreMfa p = preMfa.get(mfaToken);
        if (p == null || p.expiresAt().isBefore(Instant.now())) throw new ApiException(HttpStatus.UNAUTHORIZED, "MFA_TOKEN_EXPIRED", "Please sign in again.");
        User user = users.findById(p.userId()).orElseThrow(() -> ApiException.notFound("User"));
        if (!TotpService.verify(user.getMfaSecret(), code)) {
            events.record(user.getId(), user.getEmail(), "MFA_FAILED", false, ip, null);
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_MFA", "The authentication code is incorrect.");
        }
        preMfa.remove(mfaToken);
        events.record(user.getId(), user.getEmail(), "LOGIN", true, ip, "mfa");
        return issuePrimary(user, device, ip);
    }

    private void checkVerified(User user) {
        if (requireVerification && user.getEmail().toLowerCase(Locale.ROOT).endsWith("@revcheck.demo")) {
            throw ApiException.forbidden("Local demonstration accounts are disabled.");
        }
        if (requireVerification && !user.isEmailVerified()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "VERIFY_EMAIL", "Verify your email before signing in.");
        }
    }

    private AuthDtos.AuthResponse issuePrimary(User user, String device, String ip) {
        if (!user.isActive()) throw ApiException.forbidden("Account inactive.");
        checkVerified(user);
        if (user.isPlatformAdmin()) return issue(user, null, Role.PLATFORM_ADMIN, device, ip);
        Membership pm = primaryMembership(user);
        return issue(user, pm.getOrganizationId(), Role.valueOf(pm.getRole()), device, ip);
    }

    private Membership primaryMembership(User user) {
        return memberships.findByUserId(user.getId()).stream().filter(Membership::isActive).findFirst()
                .orElseThrow(() -> new ApiException(HttpStatus.FORBIDDEN, "NO_ORGANIZATION", "Your account is not a member of any organization."));
    }

    @Transactional
    public AuthDtos.AuthResponse refresh(String refreshToken, String device, String ip) {
        JwtService.RefreshClaims claims;
        try { claims = jwt.parseRefresh(refreshToken); } catch (Exception ex) { throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_REFRESH", "Your session has expired. Please sign in."); }
        SessionEntity session = sessions.findByRefreshTokenHash(SequenceService.sha256(refreshToken))
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_REFRESH", "Your session has expired. Please sign in."));
        if (!session.isActiveAt(Instant.now())) throw new ApiException(HttpStatus.UNAUTHORIZED, "SESSION_REVOKED", "Your session has ended. Please sign in.");
        User user = users.findById(session.getUserId()).orElseThrow(() -> ApiException.notFound("User"));
        if (!user.isActive()) throw new ApiException(HttpStatus.FORBIDDEN, "ACCOUNT_INACTIVE", "This account is deactivated.");
        checkVerified(user);
        if (session.getOrganizationId() == null) {
            if (!user.isPlatformAdmin()) throw ApiException.forbidden("Platform access revoked.");
            session.setRevokedAt(Instant.now());
            return issue(user, null, Role.PLATFORM_ADMIN, device, ip);
        }
        Membership membership = memberships.findByUserIdAndOrganizationId(user.getId(), session.getOrganizationId())
                .orElseThrow(() -> new ApiException(HttpStatus.FORBIDDEN, "NO_ORGANIZATION", "You are no longer a member of this organization."));
        if (!membership.isActive()) throw new ApiException(HttpStatus.FORBIDDEN, "MEMBERSHIP_INACTIVE", "Your membership is inactive.");
        session.setRevokedAt(Instant.now());
        sessions.save(session);
        return issue(user, membership.getOrganizationId(), Role.valueOf(membership.getRole()), device, ip);
    }

    @Transactional
    public void logout(String refreshToken) {
        sessions.findByRefreshTokenHash(SequenceService.sha256(refreshToken)).ifPresent(s -> s.setRevokedAt(Instant.now()));
    }

    @Transactional
    public AuthDtos.AuthResponse switchOrganization(UUID organizationId, String device, String ip) {
        UserPrincipal p = UserPrincipal.current();
        Membership m = memberships.findByUserIdAndOrganizationId(p.userId(), organizationId)
                .orElseThrow(() -> new ApiException(HttpStatus.FORBIDDEN, "NOT_A_MEMBER", "You are not a member of that organization."));
        if (!m.isActive()) throw new ApiException(HttpStatus.FORBIDDEN, "MEMBERSHIP_INACTIVE", "Your membership is inactive.");
        User user = users.findById(p.userId()).orElseThrow(() -> ApiException.notFound("User"));
        return issue(user, organizationId, Role.valueOf(m.getRole()), device, ip);
    }

    private AuthDtos.AuthResponse issue(User user, UUID orgId, Role role, String device, String ip) {
        SessionEntity s = new SessionEntity();
        s.setUserId(user.getId());
        s.setOrganizationId(orgId);
        s.setDeviceInfo(device);
        s.setIpAddress(ip);
        s.setLastUsedAt(Instant.now());
        s.setExpiresAt(Instant.now().plus(30, ChronoUnit.DAYS));
        // The refresh JWT carries the session id, so the row is inserted first (with a unique placeholder that
        // satisfies the NOT NULL constraint) and completed in the same transaction once the tokens exist.
        s.setRefreshTokenHash("pending:" + UUID.randomUUID());
        sessions.save(s);
        JwtService.Tokens t = jwt.issue(user.getId(), orgId, role, s.getId().toString(), true);
        s.setRefreshTokenHash(SequenceService.sha256(t.refreshToken()));
        sessions.save(s);
        user.setLastLoginAt(Instant.now());
        events.record(user.getId(), user.getEmail(), "LOGIN", true, ip, "role " + role);
        return new AuthDtos.AuthResponse(t.accessToken(), t.refreshToken(), t.accessExpiresAt().toString(), meFor(user, orgId, role));
    }

    // ───────────────────────── Current user ─────────────────────────

    @Transactional(readOnly = true)
    public AuthDtos.MeResponse me() {
        UserPrincipal p = UserPrincipal.current();
        User user = users.findById(p.userId()).orElseThrow(() -> ApiException.notFound("User"));
        return meFor(user, p.organizationId(), p.role());
    }

    private AuthDtos.MeResponse meFor(User user, UUID orgId, Role role) {
        Organization org = orgId == null ? null : organizations.findById(orgId).orElse(null);
        List<AuthDtos.MembershipView> ms = memberships.findByUserId(user.getId()).stream().map(m ->
                new AuthDtos.MembershipView(m.getOrganizationId(), organizations.findById(m.getOrganizationId()).map(Organization::getName).orElse("—"),
                        m.getRole(), Boolean.TRUE.equals(m.getIsOwner()), m.getDepartmentId(), m.getStatus())).toList();
        List<String> perms = role.permissions().contains(Role.ALL) ? List.of(Role.ALL) : role.permissions().stream().sorted().toList();
        return new AuthDtos.MeResponse(user.getId(), user.getEmail(), user.getName(), user.getJobTitle(), role, orgId,
                org != null ? org.getName() : "RevCheck Platform", perms, user.isEmailVerified(), user.isMfaEnabled(),
                user.isMustChangePassword(), user.isPlatformAdmin(), org == null ? null : AuthDtos.org(org, org.getOnboardingCompletedAt() != null), ms);
    }

    @Transactional(readOnly = true)
    public List<AuthDtos.SessionView> sessions() {
        UserPrincipal p = UserPrincipal.current();
        UUID currentSession = null;
        var auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getCredentials() instanceof String token) {
            try { currentSession = jwt.parseAccess(token).sessionId(); } catch (Exception ignored) {}
        }
        UUID current = currentSession;
        return sessions.findByUserIdOrderByLastUsedAtDesc(p.userId()).stream().filter(s -> s.getRevokedAt() == null)
                .map(s -> new AuthDtos.SessionView(s.getId(), s.getDeviceInfo(), s.getIpAddress(), s.getCreatedAt().toString(), s.getLastUsedAt().toString(), s.getExpiresAt().toString(), s.getId().equals(current))).toList();
    }

    @Transactional
    public void revokeSession(UUID id) {
        SessionEntity s = sessions.findById(id).orElseThrow(() -> ApiException.notFound("Session"));
        if (!s.getUserId().equals(UserPrincipal.current().userId())) throw ApiException.forbidden("Not your session.");
        s.setRevokedAt(Instant.now());
    }

    // ───────────────────────── Password reset / change ─────────────────────────

    @Transactional
    public void forgotPassword(String emailRaw) {
        String emailNorm = PasswordPolicy.normalizeEmail(emailRaw);
        users.findByEmailIgnoreCase(emailNorm).ifPresent(user -> {
            tokens.deleteByUserIdAndPurpose(user.getId(), "RESET_PASSWORD");
            String raw = SequenceService.randomToken();
            ActionToken t = new ActionToken();
            t.setUserId(user.getId());
            t.setEmail(emailNorm);
            t.setPurpose("RESET_PASSWORD");
            t.setTokenHash(SequenceService.sha256(raw));
            t.setExpiresAt(Instant.now().plus(1, ChronoUnit.HOURS));
            tokens.save(t);
            email.send(emailNorm, "Reset your RevCheck password", "Reset your password: " + baseUrl + "/reset-password?token=" + raw + "\n\nThis link expires in 1 hour. If you did not request it, ignore this email.");
            events.record(user.getId(), emailNorm, "PASSWORD_RESET_REQUESTED", true, null, null);
        });
    }

    @Transactional
    public void resetPassword(String token, String newPassword) {
        ActionToken t = resolve(token, "RESET_PASSWORD");
        PasswordPolicy.validate(newPassword);
        User user = users.findById(t.getUserId()).orElseThrow(() -> ApiException.notFound("User"));
        user.setPasswordHash(encoder.encode(newPassword));
        user.setMustChangePassword(false);
        user.setLockedUntil(null);
        user.setFailedLoginCount(0);
        t.setUsedAt(Instant.now());
        sessions.deleteByUserId(user.getId());
        events.record(user.getId(), user.getEmail(), "PASSWORD_RESET", true, null, null);
    }

    @Transactional
    public void changePassword(String currentPassword, String newPassword) {
        UserPrincipal p = UserPrincipal.current();
        User user = users.findById(p.userId()).orElseThrow(() -> ApiException.notFound("User"));
        if (!encoder.matches(currentPassword, user.getPasswordHash())) throw ApiException.badRequest("Current password is incorrect.");
        PasswordPolicy.validate(newPassword);
        user.setPasswordHash(encoder.encode(newPassword));
        user.setMustChangePassword(false);
        events.record(user.getId(), user.getEmail(), "PASSWORD_CHANGED", true, null, null);
    }

    // ───────────────────────── MFA ─────────────────────────

    @Transactional
    public Map<String, String> mfaSetup() {
        User user = users.findById(UserPrincipal.current().userId()).orElseThrow(() -> ApiException.notFound("User"));
        if (user.isMfaEnabled()) throw ApiException.conflict("MFA_ALREADY_ENABLED", "Multi-factor authentication is already enabled.");
        String secret = TotpService.generateSecret();
        user.setMfaSecret(secret);
        return Map.of("secret", secret, "otpauthUrl", TotpService.provisioningUri(secret, user.getEmail(), "RevCheck"));
    }

    @Transactional
    public void mfaConfirm(String code) {
        User user = users.findById(UserPrincipal.current().userId()).orElseThrow(() -> ApiException.notFound("User"));
        if (user.getMfaSecret() == null) throw ApiException.badRequest("Start MFA setup first.");
        if (!TotpService.verify(user.getMfaSecret(), code)) throw ApiException.badRequest("The code does not match. Check the time on your authenticator.");
        user.setMfaEnabled(true);
        events.record(user.getId(), user.getEmail(), "MFA_ENABLED", true, null, null);
    }

    @Transactional
    public void mfaDisable(String code) {
        User user = users.findById(UserPrincipal.current().userId()).orElseThrow(() -> ApiException.notFound("User"));
        if (!TotpService.verify(user.getMfaSecret(), code)) throw ApiException.badRequest("The code does not match.");
        user.setMfaEnabled(false);
        user.setMfaSecret(null);
        events.record(user.getId(), user.getEmail(), "MFA_DISABLED", true, null, null);
    }

    private ActionToken resolve(String raw, String purpose) {
        ActionToken t = tokens.findByTokenHash(SequenceService.sha256(raw)).orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "INVALID_TOKEN", "This link is not valid."));
        if (!purpose.equals(t.getPurpose()) || !t.isValidAt(Instant.now())) throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_TOKEN", "This link has expired or was already used.");
        return t;
    }

    /** Dev-only: lets the demo show verification/reset links without an SMTP server. */
    public List<EmailService.SentMail> devOutbox(String emailAddress) {
        if (!devEndpoints) throw ApiException.notFound("Resource");
        return email.outboxFor(emailAddress);
    }
}
