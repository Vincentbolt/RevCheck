package com.revcheck.product.entity;

import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.util.UUID;

/** Maps a customer's part number/description onto an internal product. */
@Getter
@Setter
@Entity
@Table(name = "product_customer_mappings")
public class ProductCustomerMapping extends BaseEntity {
    @Column(name = "product_id", nullable = false)
    private UUID productId;
    @Column(name = "customer_id", nullable = false)
    private UUID customerId;
    @Column(name = "customer_part_number")
    private String customerPartNumber;
    @Column(name = "customer_description")
    private String customerDescription;
    @Column(name = "approved_price", precision = 18, scale = 4)
    private BigDecimal approvedPrice;
    @Column(nullable = false)
    private String currency = "INR";
}
