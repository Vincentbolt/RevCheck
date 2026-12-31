package com.revcheck.administration.entity;

import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "support_tickets")
public class SupportTicket extends BaseEntity {
    @Column(name = "organization_id")
    private UUID organizationId;
    @Column(name = "user_id")
    private UUID userId;
    private String subject;
    @Column(columnDefinition = "text")
    private String body;
    @Column(nullable = false)
    private String status = "OPEN";
    @Column(nullable = false)
    private String priority = "NORMAL";
    @Column(name = "assigned_to")
    private UUID assignedTo;
}
