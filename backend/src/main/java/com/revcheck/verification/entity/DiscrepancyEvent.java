package com.revcheck.verification.entity;

import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "discrepancy_events")
public class DiscrepancyEvent extends BaseEntity {
    @Column(name = "discrepancy_id", nullable = false)
    private UUID discrepancyId;
    @Column(name = "actor_id")
    private UUID actorId;
    @Column(nullable = false)
    private String action;
    @Column(length = 1000)
    private String comment;
    @Column(name = "from_status")
    private String fromStatus;
    @Column(name = "to_status")
    private String toStatus;
}
