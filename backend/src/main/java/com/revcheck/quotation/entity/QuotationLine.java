package com.revcheck.quotation.entity;

import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import jakarta.persistence.Version;

import java.math.BigDecimal;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "quotation_lines")
public class QuotationLine extends BaseEntity {
    @Column(name = "quotation_version_id", nullable = false)
    private UUID quotationVersionId;
    @Column(name = "product_id")
    private UUID productId;
    @Column(name = "sort_order", nullable = false)
    private int sortOrder = 0;
    @Column(nullable = false)
    private String description;
    @Column(name = "part_number")
    private String partNumber;
    @Column(name = "customer_part_number")
    private String customerPartNumber;
    @Column(name = "material_grade")
    private String materialGrade;
    @Column(name = "drawing_number")
    private String drawingNumber;
    @Column(name = "drawing_revision")
    private String drawingRevision;
    private String tolerances;
    private String finish;
    @Column(name = "process_notes", length = 300)
    private String processNotes;
    @Column(nullable = false, precision = 18, scale = 4)
    private BigDecimal quantity;
    @Column(nullable = false)
    private String unit = "PCS";
    @Column(name = "unit_price", nullable = false, precision = 18, scale = 4)
    private BigDecimal unitPrice;
    @Column(name = "discount_pct", nullable = false, precision = 6, scale = 2)
    private BigDecimal discountPct = BigDecimal.ZERO;
    @Column(name = "unit_cost", nullable = false, precision = 18, scale = 4)
    private BigDecimal unitCost = BigDecimal.ZERO;
    @Column(name = "line_total", nullable = false, precision = 18, scale = 2)
    private BigDecimal lineTotal = BigDecimal.ZERO;
    @Column(name = "estimated_cost", nullable = false, precision = 18, scale = 2)
    private BigDecimal estimatedCost = BigDecimal.ZERO;
    @Version
    private Long version;
}
