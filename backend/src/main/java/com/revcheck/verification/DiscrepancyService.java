package com.revcheck.verification;

import com.revcheck.authentication.UserRepository;
import com.revcheck.common.exception.ApiException;
import com.revcheck.financial.BenefitService;
import com.revcheck.intelligence.CopilotService;
import com.revcheck.organization.AuditService;
import com.revcheck.organization.NotificationService;
import com.revcheck.security.Role;
import com.revcheck.security.UserPrincipal;
import com.revcheck.verification.entity.Discrepancy;
import com.revcheck.verification.entity.DiscrepancyEvent;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class DiscrepancyService {
    private static final Set<String> OPEN = Set.of("OPEN", "ASSIGNED", "IN_REVIEW", "CLARIFICATION_REQUESTED", "ESCALATED");
    private final DiscrepancyRepository discrepancies;
    private final DiscrepancyEventRepository events;
    private final UserRepository users;
    private final NotificationService notifications;
    private final CopilotService copilot;
    private final BenefitService benefits;
    private final AuditService audit;

    public record Decision(@NotBlank String decision, String comment) {} // ACCEPT | REJECT | REQUEST_CLARIFICATION
    public record Resolution(@NotBlank String resolution, java.math.BigDecimal amount, String note) {}

    @Transactional
    public Discrepancy assign(UUID id, UUID userId, String comment) {
        Discrepancy d = require(id);
        if (!OPEN.contains(d.getStatus())) throw ApiException.conflict("ALREADY_CLOSED", "This discrepancy is already closed.");
        d.setAssignedTo(userId);
        d.setStatus(userId == null ? "OPEN" : "ASSIGNED");
        record(d, "ASSIGNED", comment);
        if (userId != null) notifications.push(userId, "DISCREPANCY_ASSIGNED", "Discrepancy assigned to you: " + d.getNumber(), d.getTitle(), "/discrepancies/" + d.getId());
        return d;
    }

    @Transactional
    public Discrepancy decide(UUID id, Decision decision) {
        Discrepancy d = require(id);
        if (!OPEN.contains(d.getStatus())) throw ApiException.conflict("ALREADY_CLOSED", "This discrepancy is already closed.");
        switch (decision.decision().toUpperCase()) {
            case "ACCEPT" -> {
                // Accepting the customer's value is a commercial concession: record it for finance verification.
                d.setStatus("ACCEPTED");
                d.setResolutionNote(decision.comment());
                d.setResolvedAt(java.time.Instant.now());
                d.setResolvedBy(UserPrincipal.current().userId());
                record(d, "ACCEPTED", decision.comment());
                if (d.getFinancialImpact().signum() != 0 && !"DERIVED".equals(d.getImpactType())) {
                    benefits.proposeFromDiscrepancy(d, "ACCEPTED");
                }
            }
            case "REJECT" -> {
                d.setStatus("REJECTED");
                d.setResolutionNote(decision.comment());
                d.setResolvedAt(java.time.Instant.now());
                d.setResolvedBy(UserPrincipal.current().userId());
                record(d, "REJECTED", decision.comment());
                if (d.getFinancialImpact().signum() > 0 && "CALCULATED".equals(d.getImpactType())) benefits.proposeFromDiscrepancy(d, "REJECTED");
            }
            case "REQUEST_CLARIFICATION" -> {
                d.setStatus("CLARIFICATION_REQUESTED");
                record(d, "CLARIFICATION_REQUESTED", decision.comment());
            }
            default -> throw ApiException.badRequest("Unknown decision. Use ACCEPT, REJECT or REQUEST_CLARIFICATION.");
        }
        audit.log("DISCREPANCY_" + d.getStatus(), "Discrepancy", d.getId(), d.getNumber(), null, null);
        return d;
    }

    @Transactional
    public Discrepancy resolve(UUID id, Resolution r) {
        Discrepancy d = require(id);
        if (!OPEN.contains(d.getStatus())) throw ApiException.conflict("ALREADY_CLOSED", "This discrepancy is already closed.");
        d.setStatus("RESOLVED");
        d.setResolutionNote(r.note());
        d.setResolvedAt(java.time.Instant.now());
        d.setResolvedBy(UserPrincipal.current().userId());
        if (r.amount() != null) d.setFinancialImpact(r.amount());
        record(d, "RESOLVED", r.note());
        if (d.getFinancialImpact().signum() > 0) benefits.proposeFromDiscrepancy(d, "RESOLVED");
        audit.log("DISCREPANCY_RESOLVED", "Discrepancy", d.getId(), d.getNumber(), null, null);
        return d;
    }

    @Transactional
    public Discrepancy escalate(UUID id) {
        Discrepancy d = require(id);
        if (!OPEN.contains(d.getStatus())) throw ApiException.conflict("ALREADY_CLOSED", "This discrepancy is already closed.");
        d.setStatus("ESCALATED");
        record(d, "ESCALATED", "Escalated to organization owners");
        notifications.pushRoles(d.getOrganizationId(), NotificationService.roles(Role.OWNER, Role.ADMIN), "DISCREPANCY_ESCALATED", "Discrepancy escalated: " + d.getNumber(), d.getTitle(), "/discrepancies/" + d.getId());
        return d;
    }

    @Transactional
    public void comment(UUID id, String text) {
        Discrepancy d = require(id);
        if (text == null || text.isBlank()) throw ApiException.badRequest("Comment cannot be empty.");
        record(d, "COMMENTED", text.trim());
    }

    /** Drafts (never sends) a clarification email for the customer. */
    public Map<String, String> clarificationEmail(UUID id) {
        Discrepancy d = require(id);
        return copilot.clarificationEmail(d);
    }

    private void record(Discrepancy d, String action, String comment) {
        DiscrepancyEvent e = new DiscrepancyEvent();
        e.setDiscrepancyId(d.getId());
        e.setActorId(UserPrincipal.currentOrNull() == null ? null : UserPrincipal.current().userId());
        e.setAction(action);
        e.setComment(comment);
        e.setFromStatus(null);
        e.setToStatus(d.getStatus());
        events.save(e);
    }

    private Discrepancy require(UUID id) { return discrepancies.findById(id).orElseThrow(() -> ApiException.notFound("Discrepancy")); }
}
