package com.revcheck.documents.entity;

import com.fasterxml.jackson.databind.JsonNode;
import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;

@Getter
@Setter
@Entity
@Table(name = "extraction_jobs")
public class ExtractionJob extends TenantEntity {
    @Column(name = "document_id", nullable = false)
    private java.util.UUID documentId;
    @Column(name="source_version")
    private Integer sourceVersion;
    @Column(name="source_hash", length=64)
    private String sourceHash;
    @Column(nullable = false)
    private String mode = "AI"; // AI, FIXTURE, MANUAL
    private String provider;
    private String model;
    @Column(name = "prompt_version")
    private String promptVersion;
    @Column(nullable = false)
    private String status = "PENDING"; // PENDING, RUNNING, SUCCEEDED, FAILED
    @Column(nullable = false)
    private int attempt = 0;
    @Column(name = "text_content", columnDefinition = "text")
    private String textContent;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "extracted_json", columnDefinition = "jsonb")
    private JsonNode extractedJson;
    @Column(precision = 5, scale = 4)
    private BigDecimal confidence;
    @Column(name = "tokens_in", nullable = false)
    private int tokensIn = 0;
    @Column(name = "tokens_out", nullable = false)
    private int tokensOut = 0;
    @Column(name = "cost_usd", nullable = false, precision = 12, scale = 6)
    private BigDecimal costUsd = BigDecimal.ZERO;
    @Column(name = "duration_ms")
    private Integer durationMs;
    @Column(name = "error_message", length = 1000)
    private String errorMessage;
    @Column(name = "started_at")
    private Instant startedAt;
    @Column(name = "finished_at")
    private Instant finishedAt;
}
