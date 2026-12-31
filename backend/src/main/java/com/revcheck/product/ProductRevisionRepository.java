package com.revcheck.product;

import com.revcheck.product.entity.ProductRevision;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ProductRevisionRepository extends JpaRepository<ProductRevision, UUID> {
    List<ProductRevision> findByProductIdOrderByCreatedAtDesc(UUID productId);
}
