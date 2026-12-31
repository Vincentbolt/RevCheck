package com.revcheck.documents.entity;

import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "ai_corrections")
public class AiCorrection extends BaseEntity {
    @Column(name = "extracted_field_id", nullable = false)
    private UUID extractedFieldId;
    @Column(name = "old_value", length = 2000)
    private String oldValue;
    @Column(name = "new_value", length = 2000)
    private String newValue;
    @Column(name = "corrected_by")
    private UUID correctedBy;
}
