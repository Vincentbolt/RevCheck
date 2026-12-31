package com.revcheck.orders.entity;

import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "sales_orders")
public class SalesOrder extends TenantEntity {
    @Column(name = "purchase_order_id", nullable = false)
    private UUID purchaseOrderId;
    private String number;
    @Column(nullable = false)
    private String status = "CONFIRMED";
}
