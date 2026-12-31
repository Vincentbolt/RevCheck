package com.revcheck.product;

import com.revcheck.product.entity.ProductCustomerMapping;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProductCustomerMappingRepository extends JpaRepository<ProductCustomerMapping, UUID> {
    List<ProductCustomerMapping> findByCustomerId(UUID customerId);
    List<ProductCustomerMapping> findByProductId(UUID productId);
    Optional<ProductCustomerMapping> findByCustomerIdAndCustomerPartNumberIgnoreCase(UUID customerId, String partNumber);
    Optional<ProductCustomerMapping> findByProductIdAndCustomerId(UUID productId, UUID customerId);
}
