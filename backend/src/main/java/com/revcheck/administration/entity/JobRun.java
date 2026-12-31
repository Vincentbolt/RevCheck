package com.revcheck.administration.entity;

import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "job_runs")
public class JobRun extends BaseEntity {
    @Column(name = "organization_id")
    private UUID organizationId;
    @Column(name = "job_type", nullable = false)
    private String jobType;
    @Column(nullable = false)
    private String status = "RUNNING";
    @Column(name = "ref_id")
    private UUID refId;
    @Column(name = "started_at", nullable = false)
    private Instant startedAt = Instant.now();
    @Column(name = "finished_at")
    private Instant finishedAt;
    @Column(length = 500)
    private String result;
    @Column(name = "error_message", length = 1000)
    private String errorMessage;
}
