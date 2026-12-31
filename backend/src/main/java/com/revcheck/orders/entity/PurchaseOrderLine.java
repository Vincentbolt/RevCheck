package com.revcheck.orders.entity;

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
@Table(name = "purchase_order_lines")
public class PurchaseOrderLine extends BaseEntity {
    @Column(name = "purchase_order_id", nullable = false)
    private UUID purchaseOrderId;
    @Column(name = "product_id")
    private UUID productId;
    @Column(name = "quotation_line_id")
    private UUID quotationLineId;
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
    @Column(nullable = false, precision = 18, scale = 4)
    private BigDecimal quantity;
    @Column(nullable = false)
    private String unit = "PCS";
    @Column(name = "unit_price", nullable = false, precision = 18, scale = 4)
    private BigDecimal unitPrice;
    @Column(name = "discount_pct", nullable = false, precision = 6, scale = 2)
    private BigDecimal discountPct = BigDecimal.ZERO;
    @Column(name = "line_total", nullable = false, precision = 18, scale = 2)
    private BigDecimal lineTotal = BigDecimal.ZERO;
    @Column(name = "match_status", nullable = false)
    private String matchStatus = "UNMATCHED"; // MATCHED, MISMATCH, UNMATCHED (no quotation line), EXTRA
    @Column(name = "match_confidence", precision = 5, scale = 2)
    private BigDecimal matchConfidence;
    @Column(name = "is_corrected", nullable = false)
    private boolean isCorrected = false;
    @Version
    private Long version;
}
