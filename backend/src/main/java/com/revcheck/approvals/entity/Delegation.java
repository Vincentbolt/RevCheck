package com.revcheck.approvals.entity;

import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "delegations")
public class Delegation extends TenantEntity {
    @Column(name = "from_user_id", nullable = false)
    private UUID fromUserId;
    @Column(name = "to_user_id", nullable = false)
    private UUID toUserId;
    @Column(name = "start_at", nullable = false)
    private Instant startAt;
    @Column(name = "end_at", nullable = false)
    private Instant endAt;
}
