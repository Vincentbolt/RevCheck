package com.revcheck.product.entity;

import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "product_revisions")
public class ProductRevision extends BaseEntity {
    @Column(name = "product_id", nullable = false)
    private UUID productId;
    private String revision;
    @Column(name = "drawing_revision")
    private String drawingRevision;
    @Column(name = "change_summary", columnDefinition = "text")
    private String changeSummary;
    @Column(name = "changed_by")
    private UUID changedBy;
}
