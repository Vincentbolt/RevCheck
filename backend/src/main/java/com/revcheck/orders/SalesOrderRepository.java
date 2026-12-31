package com.revcheck.orders;

import com.revcheck.orders.entity.SalesOrder;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface SalesOrderRepository extends JpaRepository<SalesOrder, UUID> {
    Optional<SalesOrder> findByPurchaseOrderId(UUID purchaseOrderId);
}
