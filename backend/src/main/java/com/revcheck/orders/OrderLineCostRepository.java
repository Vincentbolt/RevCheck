package com.revcheck.orders;

import com.revcheck.orders.entity.OrderLineCost;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface OrderLineCostRepository extends JpaRepository<OrderLineCost, UUID> {
    Optional<OrderLineCost> findByPurchaseOrderLineId(UUID lineId);
    List<OrderLineCost> findByPurchaseOrderLineIdIn(List<UUID> lineIds);
    void deleteByPurchaseOrderLineIdIn(List<UUID> lineIds);
}
