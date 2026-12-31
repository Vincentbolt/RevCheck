package com.revcheck.approvals.entity;

import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "approval_comments")
public class ApprovalComment extends BaseEntity {
    @Column(name = "flow_id", nullable = false)
    private UUID flowId;
    @Column(name = "author_id")
    private UUID authorId;
    @Column(nullable = false, length = 1000)
    private String comment;
}
