package com.revcheck.approvals.entity;

import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import jakarta.persistence.Version;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "approval_tasks")
public class ApprovalTask extends BaseEntity {
    @Column(name = "flow_id", nullable = false)
    private UUID flowId;
    @Column(name = "step_index", nullable = false)
    private int stepIndex;
    @Column(nullable = false)
    private String role;
    @Column(name = "assigned_to")
    private UUID assignedTo;
    @Column(nullable = false)
    private String status = "PENDING";
    @Column(name = "due_at")
    private Instant dueAt;
    @Column(name = "decided_at")
    private Instant decidedAt;
    @Column(name = "decision_comment", length = 1000)
    private String decisionComment;
    @Column(name = "decided_by")
    private UUID decidedBy;
    @Version
    private Long version;
}
