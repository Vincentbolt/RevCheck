package com.revcheck.organization;

import com.revcheck.authentication.*;
import com.revcheck.authentication.entity.*;
import com.revcheck.common.api.ApiResponse;
import com.revcheck.common.exception.ApiException;
import com.revcheck.common.service.SequenceService;
import com.revcheck.organization.entity.*;
import com.revcheck.security.PasswordPolicy;
import com.revcheck.security.Role;
import com.revcheck.security.UserPrincipal;
import com.revcheck.subscription.UsageService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class OrganizationController {
    private final OrganizationRepository organizations;
    private final UserRepository users;
    private final MembershipRepository memberships;
    private final DepartmentRepository departments;
    private final InvitationRepository invitations;
    private final NotificationRepository notifications;
    private final AuditLogRepository auditLogs;
    private final NotificationService notificationService;
    private final AuditService audit;
    private final PasswordEncoder encoder;
    private final SequenceService sequences;
    private final EmailService mailer;
    private final UsageService usage;

    public record OrgUpdate(String name, String industry, String country, String currency, String timezone, String preferredUom, java.math.BigDecimal defaultProfitMarginPct,
                            String employeeCount, String monthlyOrderVolume, String erpSoftware, String accountingSoftware, String approvalHierarchy, String onboardingStep, String logoKey) {}
    public record UserUpdate(String name, String jobTitle, String phone) {}
    public record MemberRequest(@Email @NotBlank String email, @NotBlank String name, @NotBlank String role, UUID departmentId, String password) {}
    public record RoleRequest(@NotBlank String role, UUID departmentId) {}
    public record DepartmentRequest(@NotBlank String code, @NotBlank String name) {}
    public record InviteRequest(@Email @NotBlank String email, @NotBlank String role, UUID departmentId) {}
    public record AcceptInvite(@NotBlank String token, @NotBlank String name, @NotBlank String password) {}

    // ── Organization ────────────────────────────────────────────────────
    @GetMapping("/organization")
    public ApiResponse<Organization> org() { return ApiResponse.ok(requireOrg()); }

    @PutMapping("/organization")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:settings:write')")
    public ApiResponse<Organization> updateOrg(@Valid @RequestBody OrgUpdate r) {
        Organization o = requireOrg();
        if (r.name() != null) o.setName(r.name().trim());
        if (r.industry() != null) o.setIndustry(r.industry().toUpperCase());
        if (r.country() != null) o.setCountry(r.country());
        if (r.currency() != null && r.currency().matches("[A-Za-z]{3}")) o.setCurrency(r.currency().toUpperCase());
        if (r.timezone() != null) o.setTimezone(r.timezone());
        if (r.preferredUom() != null) o.setPreferredUom(r.preferredUom());
        if (r.defaultProfitMarginPct() != null) o.setDefaultProfitMarginPct(r.defaultProfitMarginPct());
        if (r.employeeCount() != null) o.setEmployeeCount(r.employeeCount());
        if (r.monthlyOrderVolume() != null) o.setMonthlyOrderVolume(r.monthlyOrderVolume());
        if (r.erpSoftware() != null) o.setErpSoftware(r.erpSoftware());
        if (r.accountingSoftware() != null) o.setAccountingSoftware(r.accountingSoftware());
        if (r.approvalHierarchy() != null) o.setApprovalHierarchy(r.approvalHierarchy());
        if (r.logoKey() != null) o.setLogoKey(r.logoKey());
        if (r.onboardingStep() != null) {
            o.setOnboardingStep(r.onboardingStep().toUpperCase());
            if ("DONE".equals(o.getOnboardingStep()) && o.getOnboardingCompletedAt() == null) { o.setOnboardingCompletedAt(Instant.now()); audit.log("ONBOARDING_COMPLETED", "Organization", o.getId(), o.getName(), null, null); }
        }
        audit.log("ORGANIZATION_UPDATED", "Organization", o.getId(), o.getName(), null, null);
        return ApiResponse.ok(organizations.save(o));
    }

    @GetMapping("/organization/departments")
    public ApiResponse<List<Department>> departments() { return ApiResponse.list(departments.findByOrganizationIdOrderByCode(UserPrincipal.current().organizationId())); }

    @PostMapping("/organization/departments")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:settings:write')")
    public ApiResponse<Department> addDepartment(@Valid @RequestBody DepartmentRequest r) {
        UUID org = UserPrincipal.current().organizationId();
        if (departments.findByOrganizationIdAndCodeIgnoreCase(org, r.code()).isPresent()) throw ApiException.conflict("CODE_IN_USE", "Department code already exists.");
        Department d = new Department();
        d.setCode(r.code().trim().toUpperCase()); d.setName(r.name().trim());
        return ApiResponse.ok(departments.save(d));
    }

    @PutMapping("/organization/departments/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:settings:write')")
    public ApiResponse<Department> updateDepartment(@PathVariable UUID id, @Valid @RequestBody DepartmentRequest r) {
        Department d = departments.findById(id).orElseThrow(() -> ApiException.notFound("Department"));
        d.setCode(r.code().trim().toUpperCase()); d.setName(r.name().trim());
        return ApiResponse.ok(departments.save(d));
    }

    @DeleteMapping("/organization/departments/{id}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:settings:write')")
    public ApiResponse<Void> deleteDepartment(@PathVariable UUID id) {
        departments.findById(id).ifPresent(d -> { memberships.findByOrganizationId(UserPrincipal.current().organizationId()).forEach(m -> { if (id.equals(m.getDepartmentId())) { m.setDepartmentId(null); memberships.save(m); } }); departments.delete(d); });
        return ApiResponse.ok(null);
    }

    // ── Team ─────────────────────────────────────────────────────────────
    @GetMapping("/users")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:settings:read')")
    public ApiResponse<List<Map<String, Object>>> usersList() {
        UUID org = UserPrincipal.current().organizationId();
        List<Map<String, Object>> out = new ArrayList<>();
        Map<UUID, String> depName = new HashMap<>();
        departments.findByOrganizationIdOrderByCode(org).forEach(d -> depName.put(d.getId(), d.getName()));
        for (Membership m : memberships.findByOrganizationId(org)) {
            User u = users.findById(m.getUserId()).orElse(null);
            if (u == null) continue;
            Map<String, Object> x = new LinkedHashMap<>();
            x.put("id", u.getId()); x.put("membershipId", m.getId()); x.put("name", u.getName()); x.put("email", u.getEmail()); x.put("jobTitle", u.getJobTitle()); x.put("phone", u.getPhone());
            x.put("role", m.getRole()); x.put("status", m.getStatus()); x.put("isOwner", m.getIsOwner()); x.put("departmentId", m.getDepartmentId());
            x.put("department", m.getDepartmentId() == null ? null : depName.get(m.getDepartmentId())); x.put("lastLoginAt", u.getLastLoginAt()); x.put("mfaEnabled", u.isMfaEnabled()); x.put("emailVerified", u.isEmailVerified());
            out.add(x);
        }
        out.sort(Comparator.comparing(x -> String.valueOf(x.get("name"))));
        return ApiResponse.list(out);
    }

    /** Adds a member: existing users are attached to the organization; new users receive an invitation email with a temporary password. */
    @PostMapping("/users")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:settings:write')")
    @Transactional
    public ApiResponse<Map<String, Object>> addUser(@Valid @RequestBody MemberRequest r) {
        UUID org = UserPrincipal.current().organizationId();
        if (!Role.isValid(r.role()) || r.role().equals("PLATFORM_ADMIN") || r.role().equals("OWNER")) throw ApiException.badRequest("Unknown role.");
        Organization o = requireOrg();
        usage.checkSeat(org);
        String email = PasswordPolicy.normalizeEmail(r.email());
        User u = users.findByEmailIgnoreCase(email).orElseGet(() -> {
            String temp = r.password() == null || r.password().isBlank() ? "Rc-" + UUID.randomUUID().toString().substring(0, 10) + "9" : r.password();
            PasswordPolicy.validate(temp);
            User n = new User();
            n.setEmail(email); n.setName(r.name().trim()); n.setPasswordHash(encoder.encode(temp)); n.setMustChangePassword(r.password() == null || r.password().isBlank());
            users.save(n);
            if (n.isMustChangePassword()) mailer.send(email, "Welcome to RevCheck", "You have been added to " + o.getName() + " on RevCheck.\nSign in at " + mailer.baseUrl() + "/login\nTemporary password: " + temp + "\nYou will be asked to change it after signing in.");
            return n;
        });
        if (memberships.findByUserIdAndOrganizationId(u.getId(), org).isPresent()) throw ApiException.conflict("ALREADY_MEMBER", "This user is already a member of the organization.");
        Membership m = new Membership();
        m.setUserId(u.getId()); m.setOrganizationId(org); m.setRole(r.role().toUpperCase()); m.setDepartmentId(r.departmentId()); m.setInvitedBy(UserPrincipal.current().userId());
        memberships.save(m);
        audit.log("MEMBER_ADDED", "User", u.getId(), u.getEmail(), null, null);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("userId", u.getId()); out.put("membershipId", m.getId()); out.put("temporaryPasswordIssued", u.isMustChangePassword());
        return ApiResponse.ok(out);
    }

    @PutMapping("/users/{membershipId}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:settings:write')")
    public ApiResponse<Void> updateMember(@PathVariable UUID membershipId, @Valid @RequestBody RoleRequest r) {
        Membership m = memberships.findById(membershipId).orElseThrow(() -> ApiException.notFound("Member"));
        if (!m.getOrganizationId().equals(UserPrincipal.current().organizationId())) throw ApiException.notFound("Member");
        if (!Role.isValid(r.role()) || r.role().equals("PLATFORM_ADMIN") || r.role().equals("OWNER")) throw ApiException.badRequest("Unknown role.");
        if (Boolean.TRUE.equals(m.getIsOwner()) && !"OWNER".equals(r.role())) throw ApiException.badRequest("Transfer ownership before changing the owner's role.");
        m.setRole(r.role().toUpperCase()); m.setDepartmentId(r.departmentId());
        memberships.save(m);
        audit.log("MEMBER_ROLE_CHANGED", "User", m.getUserId(), r.role(), null, null);
        return ApiResponse.ok(null);
    }

    @DeleteMapping("/users/{membershipId}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:settings:write')")
    public ApiResponse<Void> deactivateMember(@PathVariable UUID membershipId) {
        Membership m = memberships.findById(membershipId).orElseThrow(() -> ApiException.notFound("Member"));
        if (Boolean.TRUE.equals(m.getIsOwner())) throw ApiException.badRequest("The organization owner cannot be removed. Transfer ownership first.");
        m.setStatus("INACTIVE");
        memberships.save(m);
        audit.log("MEMBER_DEACTIVATED", "User", m.getUserId(), null, null, null);
        return ApiResponse.ok(null);
    }

    @PostMapping("/users/{membershipId}/reactivate")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:settings:write')")
    @Transactional
    public ApiResponse<Void> reactivate(@PathVariable UUID membershipId) {
        Membership m = memberships.findById(membershipId).orElseThrow(() -> ApiException.notFound("Member"));
        if (!m.getOrganizationId().equals(UserPrincipal.current().organizationId())) throw ApiException.notFound("Member");
        if (!"ACTIVE".equals(m.getStatus())) usage.checkSeat(m.getOrganizationId());
        m.setStatus("ACTIVE");
        memberships.save(m);
        return ApiResponse.ok(null);
    }

    // ── Invitations (email link) ────────────────────────────────────────
    @GetMapping("/invitations")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:settings:read')")
    public ApiResponse<List<Invitation>> invitationsList() { return ApiResponse.list(invitations.findByOrganizationIdOrderByCreatedAtDesc(UserPrincipal.current().organizationId())); }

    @PostMapping("/invitations")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:settings:write')")
    public ApiResponse<Invitation> invite(@Valid @RequestBody InviteRequest r) {
        UUID org = UserPrincipal.current().organizationId();
        String emailNorm = PasswordPolicy.normalizeEmail(r.email());
        if (!Role.isValid(r.role()) || r.role().equals("PLATFORM_ADMIN") || r.role().equals("OWNER")) throw ApiException.badRequest("Unknown role.");
        if (users.findByEmailIgnoreCase(emailNorm).isPresent())
            throw ApiException.conflict("ALREADY_REGISTERED","Use Add member for an existing account.");
        usage.checkSeat(org);
        invitations.findByOrganizationIdAndEmailIgnoreCaseAndAcceptedAtIsNull(org, emailNorm).forEach(old -> { old.setAcceptedAt(Instant.now()); invitations.save(old); });
        String token = SequenceService.randomToken();
        Invitation i = new Invitation();
        i.setEmail(emailNorm); i.setRole(r.role().toUpperCase()); i.setDepartmentId(r.departmentId()); i.setTokenHash(SequenceService.sha256(token)); i.setExpiresAt(Instant.now().plusSeconds(7 * 24 * 3600)); i.setInvitedBy(UserPrincipal.current().userId());
        invitations.save(i);
        Organization o = requireOrg();
        mailer.send(emailNorm, "You are invited to join " + o.getName() + " on RevCheck", "Accept your invitation: " + mailer.baseUrl() + "/accept-invitation#token=" + token + "\n\nThis link expires in 7 days.");
        return ApiResponse.ok(i);
    }

    @PostMapping("/invitations/accept")
    @Transactional
    public ApiResponse<AuthDtos.MembershipView> accept(@Valid @RequestBody AcceptInvite r) {
        Invitation i = invitations.findByTokenHash(SequenceService.sha256(r.token())).orElseThrow(() -> new ApiException(org.springframework.http.HttpStatus.BAD_REQUEST, "INVALID_TOKEN", "This invitation link is not valid."));
        if (i.getAcceptedAt() != null || i.getExpiresAt().isBefore(Instant.now())) throw new ApiException(org.springframework.http.HttpStatus.BAD_REQUEST, "INVALID_TOKEN", "This invitation has expired or was already used.");
        usage.checkSeat(i.getOrganizationId());
        PasswordPolicy.validate(r.password());
        String emailNorm = PasswordPolicy.normalizeEmail(i.getEmail());
        if (!emailNorm.equalsIgnoreCase(i.getEmail())) throw ApiException.badRequest("This invitation was issued to a different email address.");
        if (users.findByEmailIgnoreCase(emailNorm).isPresent())
            throw ApiException.conflict("ALREADY_REGISTERED","Ask the administrator to use Add member for an existing account.");
        User u = new User();
        u.setEmail(emailNorm); u.setName(r.name().trim()); u.setPasswordHash(encoder.encode(r.password())); u.setEmailVerifiedAt(Instant.now());
        users.save(u);
        Membership m = new Membership();
        m.setUserId(u.getId()); m.setOrganizationId(i.getOrganizationId()); m.setRole(i.getRole()); m.setDepartmentId(i.getDepartmentId()); m.setStatus("ACTIVE"); m.setInvitedBy(i.getInvitedBy());
        memberships.save(m);
        i.setAcceptedAt(Instant.now());
        audit.logSystem(i.getOrganizationId(), "INVITATION_ACCEPTED", "User", u.getId(), u.getEmail(), null);
        Organization o = organizations.findById(i.getOrganizationId()).orElseThrow();
        return ApiResponse.ok(new AuthDtos.MembershipView(o.getId(), o.getName(), m.getRole(), false, m.getDepartmentId(), "ACTIVE"));
    }

    // ── Notifications & audit ───────────────────────────────────────────
    @GetMapping("/notifications")
    public ApiResponse<List<Notification>> notificationsList(@RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "20") int pageSize) {
        Pageable p = PageRequest.of(Math.max(0, page - 1), Math.min(100, pageSize));
        return ApiResponse.page(notificationService.list(UserPrincipal.current().userId(), p));
    }

    @PostMapping("/notifications/{id}/read")
    public ApiResponse<Void> read(@PathVariable UUID id) { notificationService.markRead(UserPrincipal.current().userId(), id); return ApiResponse.ok(null); }

    @PostMapping("/notifications/read-all")
    public ApiResponse<Map<String, Long>> readAll() { return ApiResponse.ok(Map.of("marked", notificationService.markAllRead(UserPrincipal.current().userId()))); }

    @GetMapping("/audit-logs")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:audit:read')")
    public ApiResponse<List<AuditLog>> auditList(@RequestParam(defaultValue = "1") int page, @RequestParam(defaultValue = "25") int pageSize, @RequestParam(required = false) String action, @RequestParam(required = false) String entityType, @RequestParam(required = false) UUID actorId) {
        Pageable p = PageRequest.of(Math.max(0, page - 1), Math.min(200, pageSize));
        return ApiResponse.page(auditLogs.search(UserPrincipal.current().organizationId(), action == null || action.isBlank() ? null : action, entityType == null || entityType.isBlank() ? null : entityType, actorId, p));
    }

    // ── Profile ─────────────────────────────────────────────────────────
    @GetMapping("/profile")
    public ApiResponse<Map<String, Object>> profile() {
        User u = users.findById(UserPrincipal.current().userId()).orElseThrow(() -> ApiException.notFound("User"));
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", u.getId()); m.put("name", u.getName()); m.put("email", u.getEmail()); m.put("jobTitle", u.getJobTitle()); m.put("phone", u.getPhone());
        m.put("mfaEnabled", u.isMfaEnabled()); m.put("emailVerified", u.isEmailVerified()); m.put("lastLoginAt", u.getLastLoginAt()); m.put("createdAt", u.getCreatedAt());
        return ApiResponse.ok(m);
    }

    @PutMapping("/profile")
    public ApiResponse<Void> updateProfile(@Valid @RequestBody UserUpdate r) {
        User u = users.findById(UserPrincipal.current().userId()).orElseThrow(() -> ApiException.notFound("User"));
        if (r.name() != null) u.setName(r.name().trim());
        u.setJobTitle(r.jobTitle()); u.setPhone(r.phone());
        users.save(u);
        return ApiResponse.ok(null);
    }

    @GetMapping("/organization/usage")
    public ApiResponse<Map<String, Object>> usageView() { return ApiResponse.ok(usage.usage(UserPrincipal.current().organizationId())); }

    @GetMapping("/organization/members")
    public ApiResponse<List<AuthDtos.MembershipView>> myMemberships() {
        List<AuthDtos.MembershipView> out = new ArrayList<>();
        for (Membership m : memberships.findByUserId(UserPrincipal.current().userId())) {
            if (!m.isActive()) continue;
            Organization o = organizations.findById(m.getOrganizationId()).orElse(null);
            if (o != null) out.add(new AuthDtos.MembershipView(o.getId(), o.getName(), m.getRole(), Boolean.TRUE.equals(m.getIsOwner()), m.getDepartmentId(), m.getStatus()));
        }
        return ApiResponse.list(out);
    }

    private Organization requireOrg() { return organizations.findById(UserPrincipal.current().organizationId()).orElseThrow(() -> ApiException.notFound("Organization")); }
}
