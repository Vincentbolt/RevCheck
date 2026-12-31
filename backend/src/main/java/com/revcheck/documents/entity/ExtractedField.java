package com.revcheck.documents.entity;

import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "extracted_fields")
public class ExtractedField extends BaseEntity {
    @Column(name = "extraction_job_id", nullable = false)
    private UUID extractionJobId;
    @Column(name = "field_name", nullable = false)
    private String fieldName;
    @Column(name = "field_value", length = 2000)
    private String fieldValue;
    @Column(nullable = false, precision = 5, scale = 4)
    private BigDecimal confidence = BigDecimal.ZERO;
    @Column(name = "page_number")
    private Integer pageNumber;
    @Column(name = "source_text", length = 2000)
    private String sourceText;
    @Column(name = "is_corrected", nullable = false)
    private boolean isCorrected = false;
}
