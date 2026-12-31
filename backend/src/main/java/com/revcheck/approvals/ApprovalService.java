package com.revcheck.approvals;

import com.fasterxml.jackson.databind.JsonNode;
import com.revcheck.approvals.entity.*;
import com.revcheck.authentication.UserRepository;
import com.revcheck.authentication.entity.User;
import com.revcheck.common.exception.ApiException;
import com.revcheck.common.service.SequenceService;
import com.revcheck.organization.AuditService;
import com.revcheck.organization.NotificationService;
import com.revcheck.security.Role;
import com.revcheck.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class ApprovalService {
    private final ApprovalPolicyRepository policies;
    private final ApprovalFlowRepository flows;
    private final ApprovalTaskRepository tasks;
    private final ApprovalCommentRepository comments;
    private final DelegationRepository delegations;
    private final UserRepository users;
    private final NotificationService notifications;
    private final AuditService audit;
    private final ApplicationEventPublisher events;

    // ───────────────────────── Policies ─────────────────────────

    @Transactional(readOnly = true)
    public List<ApprovalPolicy> policies() { return policies.findByOrganizationIdOrderByCreatedAtDesc(UserPrincipal.current().organizationId()); }

    @Transactional
    public ApprovalPolicy savePolicy(ApprovalPolicy p) {
        validateSteps(p.getSteps());
        return policies.save(p);
    }

    @Transactional
    public void deletePolicy(UUID id) {
        ApprovalPolicy p = policies.findById(id).orElseThrow(() -> ApiException.notFound("Approval policy"));
        policies.delete(p);
    }

    private void validateSteps(JsonNode steps) {
        if (steps == null || !steps.isArray() || steps.isEmpty()) throw ApiException.badRequest("At least one approver step is required.");
        for (JsonNode s : steps) {
            String role = s.path("role").asText(null);
            if (role == null || !Role.isValid(role) || role.equals("PLATFORM_ADMIN")) throw ApiException.badRequest("Each step needs a valid organization role.");
        }
    }

    // ───────────────────────── Start a flow ─────────────────────────

    /**
     * Starts an approval flow if any active policy for the entity type matches the entity's attributes.
     * Attributes are plain values (numbers or strings) such as priceVariancePct, severity, marginPct, additionalCost.
     * Returns empty when no policy applies (entity is auto-approved by configuration).
     */
    @Transactional
    public Optional<ApprovalFlow> startFlow(String entityType, UUID entityId, String entityLabel, BigDecimal amount, Map<String, Object> attributes) {
        UUID org = UserPrincipal.current().organizationId();
        ApprovalPolicy matched = policies.findByOrganizationIdAndEntityTypeAndIsActiveTrue(org, entityType).stream()
                .filter(p -> matches(p, attributes))
                .findFirst().orElse(null);
        if (matched == null) return Optional.empty();

        ApprovalFlow flow = new ApprovalFlow();
        flow.setEntityType(entityType);
        flow.setEntityId(entityId);
        flow.setEntityLabel(entityLabel);
        flow.setAmount(amount == null ? BigDecimal.ZERO : amount);
        flow.setPolicyId(matched.getId());
        flow.setCreatedBy(UserPrincipal.current().userId());
        flows.save(flow);
        JsonNode steps = matched.getSteps();
        boolean parallel = steps.size() > 0 && steps.get(0).path("parallel").asBoolean(false);
        if (parallel) {
            for (int i = 0; i < steps.size(); i++) createTask(flow, steps.get(i), i);
        } else {
            createTask(flow, steps.get(0), 0);
        }
        audit.log("APPROVAL_STARTED", "ApprovalFlow", flow.getId(), entityLabel, null, null);
        return Optional.of(flow);
    }

    private boolean matches(ApprovalPolicy p, Map<String, Object> attrs) {
        if (p.getConditionField() == null) return true; // unconditional policy
        Object v = attrs == null ? null : attrs.get(p.getConditionField());
        if (v == null) return false;
        String op = p.getConditionOp() == null ? "GTE" : p.getConditionOp();
        try {
            if ("EQ".equals(op) || "IN".equals(op) || "NEQ".equals(op)) {
                String s = v.toString().toUpperCase();
                if ("IN".equals(op)) return Arrays.asList(p.getConditionText().toUpperCase().split("\\s*,\\s*")).contains(s);
                if ("EQ".equals(op)) return p.getConditionText() != null && p.getConditionText().equalsIgnoreCase(s);
                return p.getConditionText() != null && !p.getConditionText().equalsIgnoreCase(s);
            }
            BigDecimal actual = new BigDecimal(v.toString());
            BigDecimal threshold = p.getConditionValue();
            return switch (op) {
                case "GT" -> actual.compareTo(threshold) > 0;
                case "LT" -> actual.compareTo(threshold) < 0;
                case "LTE" -> actual.compareTo(threshold) <= 0;
                default -> actual.compareTo(threshold) >= 0;
            };
        } catch (NumberFormatException e) {
            return false;
        }
    }

    private void createTask(ApprovalFlow flow, JsonNode step, int index) {
        ApprovalTask t = new ApprovalTask();
        t.setFlowId(flow.getId());
        t.setStepIndex(index);
        t.setRole(step.path("role").asText());
        long sla = step.path("slaHours").asLong(48);
        t.setDueAt(Instant.now().plus(sla, ChronoUnit.HOURS));
        tasks.save(t);
        notifications.pushRoles(flow.getOrganizationId(), List.of(t.getRole()), "APPROVAL_REQUESTED",
                "Approval requested: " + flow.getEntityLabel(), "Step " + (index + 1) + " awaits your decision.", "/approvals");
    }

    // ───────────────────────── Decide ─────────────────────────

    @Transactional
    public ApprovalFlow decide(UUID taskId, boolean approve, String comment) {
        UserPrincipal p = UserPrincipal.current();
        ApprovalTask task = tasks.findById(taskId).orElseThrow(() -> ApiException.notFound("Approval task"));
        ApprovalFlow flow = flows.findById(task.getFlowId()).orElseThrow(() -> ApiException.notFound("Approval flow"));
        if (!flow.getOrganizationId().equals(p.organizationId())) throw ApiException.forbidden("Not your organization's approval.");
        if (!"PENDING".equals(flow.getStatus())) throw ApiException.conflict("FLOW_CLOSED", "This approval flow is already closed.");
        if (!"PENDING".equals(task.getStatus()) && !"ESCALATED".equals(task.getStatus())) throw ApiException.conflict("TASK_CLOSED", "This task was already decided.");

        if (!canDecide(p, task)) {
            throw ApiException.forbidden("This decision is restricted to the " + task.getRole().replace('_', ' ') + " role.");
        }

        task.setStatus(approve ? "APPROVED" : "REJECTED");
        task.setDecidedAt(Instant.now());
        task.setDecisionComment(comment);
        task.setDecidedBy(p.userId());
        tasks.save(task);
        if (comment != null && !comment.isBlank()) addComment(flow.getId(), comment);

        if (!approve) {
            flow.setStatus("REJECTED");
            flow.setCompletedAt(Instant.now());
            tasks.findByFlowIdAndStatus(flow.getId(), "PENDING").forEach(t -> t.setStatus("CANCELLED"));
        } else {
            JsonNode steps = flow.getPolicyId() == null ? null : policies.findById(flow.getPolicyId()).map(ApprovalPolicy::getSteps).orElse(null);
            boolean parallel = steps != null && steps.size() > 0 && steps.get(0).path("parallel").asBoolean(false);
            boolean stepDone = parallel
                    ? tasks.findByFlowIdAndStatus(flow.getId(), "PENDING").stream().noneMatch(t -> t.getStepIndex() == task.getStepIndex())
                    : true;
            if (stepDone && !parallel && flow.getCurrentStep() + 1 < (steps == null ? 0 : steps.size())) {
                flow.setCurrentStep(flow.getCurrentStep() + 1);
                createTask(flow, steps.get(flow.getCurrentStep()), flow.getCurrentStep());
            } else if (parallel && tasks.findByFlowIdAndStatus(flow.getId(), "PENDING").isEmpty()) {
                complete(flow);
            } else if (!parallel) {
                complete(flow);
            }
        }
        flows.save(flow);
        audit.log(approve ? "APPROVAL_APPROVED" : "APPROVAL_REJECTED", "ApprovalFlow", flow.getId(), flow.getEntityLabel(), null, null);
        if (!"PENDING".equals(flow.getStatus())) {
            events.publishEvent(new ApprovalCompletedEvent(flow.getOrganizationId(), flow.getEntityType(), flow.getEntityId(), approve, comment));
        }
        return flow;
    }

    private void complete(ApprovalFlow flow) {
        flow.setStatus("APPROVED");
        flow.setCompletedAt(Instant.now());
    }

    @Transactional
    public void cancelFlow(UUID flowId, String reason) {
        ApprovalFlow flow = flows.findById(flowId).orElseThrow(() -> ApiException.notFound("Approval flow"));
        if (!"PENDING".equals(flow.getStatus())) return;
        flow.setStatus("CANCELLED");
        flow.setCompletedAt(Instant.now());
        tasks.findByFlowIdAndStatus(flowId, "PENDING").forEach(t -> t.setStatus("CANCELLED"));
    }

    @Transactional
    public ApprovalComment addComment(UUID flowId, String text) {
        if (text == null || text.isBlank()) throw ApiException.badRequest("Comment cannot be empty.");
        ApprovalComment c = new ApprovalComment();
        c.setFlowId(flowId);
        c.setAuthorId(UserPrincipal.current().userId());
        c.setComment(text.trim());
        return comments.save(c);
    }

    /** Reassign a pending task to a specific user (must hold the task's role). */
    @Transactional
    public ApprovalTask reassign(UUID taskId, UUID userId) {
        UserPrincipal p = UserPrincipal.current();
        if (p.role() != Role.OWNER && p.role() != Role.ADMIN) throw ApiException.forbidden("Only owners or admins can reassign approvals.");
        ApprovalTask t = tasks.findById(taskId).orElseThrow(() -> ApiException.notFound("Approval task"));
        if (!"PENDING".equals(t.getStatus())) throw ApiException.conflict("TASK_CLOSED", "Task already decided.");
        User u = users.findById(userId).orElseThrow(() -> ApiException.notFound("User"));
        t.setAssignedTo(userId);
        notifications.push(userId, "APPROVAL_ASSIGNED", "Approval assigned to you", "You have been assigned an approval task.", "/approvals");
        return tasks.save(t);
    }

    /** Scheduled escalation: pending tasks past their SLA are flagged and routed to organization owners. */
    @Scheduled(cron = "0 */15 * * * *")
    @Transactional
    public void escalateOverdue() {
        List<ApprovalTask> overdue = tasks.findByStatusAndDueAtBefore("PENDING", Instant.now());
        for (ApprovalTask t : overdue) {
            ApprovalFlow flow = flows.findById(t.getFlowId()).orElse(null);
            if (flow == null || !"PENDING".equals(flow.getStatus())) continue;
            t.setStatus("ESCALATED");
            notifications.pushRoles(flow.getOrganizationId(), NotificationService.roles(Role.OWNER, Role.ADMIN), "APPROVAL_ESCALATED",
                    "Approval overdue: " + flow.getEntityLabel(), "A pending approval passed its SLA and was escalated.", "/approvals");
        }
    }

    // ───────────────────────── Views ─────────────────────────

    /** Role membership, owner/admin override, explicit assignment or an active delegation from the assignee. */
    private boolean canDecide(UserPrincipal p, ApprovalTask task) {
        if (p.role().name().equals(task.getRole()) || p.role() == Role.OWNER || p.role() == Role.ADMIN) return true;
        if (p.userId().equals(task.getAssignedTo())) return true;
        if (task.getAssignedTo() != null) {
            return delegations.findByFromUserIdAndStartAtBeforeAndEndAtAfter(task.getAssignedTo(), Instant.now(), Instant.now())
                    .stream().anyMatch(d -> d.getToUserId().equals(p.userId()));
        }
        return false;
    }

    @Transactional(readOnly = true)
    public List<TaskView> myTasks(String statusFilter) {
        UserPrincipal p = UserPrincipal.current();
        List<TaskView> out = new ArrayList<>();
        for (ApprovalTask t : tasks.openForOrganization(p.organizationId())) {
            if (!"PENDING".equals(t.getStatus()) && !"ESCALATED".equals(t.getStatus())) continue;
            if (!canDecide(p, t)) continue;
            if (statusFilter != null && !statusFilter.isBlank() && !statusFilter.equals(t.getStatus())) continue;
            ApprovalFlow f = flows.findById(t.getFlowId()).orElse(null);
            if (f == null) continue;
            out.add(new TaskView(t.getId(), f.getEntityType(), f.getEntityId(), f.getEntityLabel(), f.getAmount(), t.getStepIndex(), steps(f), t.getStatus(), t.getRole(), t.getDueAt(), t.getCreatedAt(), f.getId()));
        }
        return out;
    }

    @Transactional(readOnly = true)
    public List<FlowView> flows(String status) {
        UUID org = UserPrincipal.current().organizationId();
        List<ApprovalFlow> all = flows.findByOrganizationIdOrderByCreatedAtDesc(org);
        List<ApprovalFlow> list;
        if (status != null && !status.isBlank()) {
            list = all.stream().filter(f -> status.equals(f.getStatus())).toList();
        } else {
            // Default view: everything pending plus a recent slice of decided flows.
            List<ApprovalFlow> decided = all.stream().filter(f -> !"PENDING".equals(f.getStatus())).limit(40).toList();
            List<ApprovalFlow> pending = all.stream().filter(f -> "PENDING".equals(f.getStatus())).toList();
            List<ApprovalFlow> merged = new ArrayList<>(pending);
            merged.addAll(decided);
            list = merged;
        }
        List<FlowView> out = new ArrayList<>();
        for (ApprovalFlow f : list) {
            List<ApprovalTask> ts = tasks.findByFlowIdOrderByStepIndexAsc(f.getId());
            int total = steps(f);
            out.add(new FlowView(f.getId(), f.getEntityType(), f.getEntityId(), f.getEntityLabel(), f.getAmount(), f.getStatus(), f.getCurrentStep(), f.getCreatedAt(), f.getCompletedAt(),
                    ts.stream().map(t -> new TaskView(t.getId(), f.getEntityType(), f.getEntityId(), f.getEntityLabel(), f.getAmount(), t.getStepIndex(), total, t.getStatus(), t.getRole(), t.getDueAt(), t.getCreatedAt(), f.getId())).toList(),
                    comments.findByFlowIdOrderByCreatedAtAsc(f.getId())));
        }
        return out;
    }

    @Transactional(readOnly = true)
    public List<ApprovalFlow> flowsFor(String entityType, UUID entityId) { return flows.findByEntityTypeAndEntityId(entityType, entityId); }

    @Transactional(readOnly = true)
    public List<ApprovalComment> comments(UUID flowId) { return comments.findByFlowIdOrderByCreatedAtAsc(flowId); }

    public record TaskView(UUID id, String entityType, UUID entityId, String entityLabel, BigDecimal amount, int stepIndex, int totalSteps,
                           String status, String role, Instant dueAt, Instant createdAt, UUID flowId) {}
    public record FlowView(UUID id, String entityType, UUID entityId, String entityLabel, BigDecimal amount, String status, int currentStep,
                           Instant createdAt, Instant completedAt, List<TaskView> tasks, List<ApprovalComment> comments) {}

    private int steps(ApprovalFlow f) {
        return f.getPolicyId() == null ? 1 : policies.findById(f.getPolicyId()).map(p -> p.getSteps().size()).orElse(1);
    }
}
