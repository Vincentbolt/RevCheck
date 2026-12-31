package com.revcheck.product;

import com.revcheck.product.entity.BomItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface BomItemRepository extends JpaRepository<BomItem, UUID> {
    List<BomItem> findByProductIdOrderBySortOrder(UUID productId);
    void deleteByProductId(UUID productId);
}
