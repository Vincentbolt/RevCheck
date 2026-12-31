package com.revcheck.product;

import com.revcheck.product.entity.Product;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProductRepository extends JpaRepository<Product, UUID> {
    Page<Product> findByOrganizationIdAndNameContainingIgnoreCaseOrOrganizationIdAndCodeContainingIgnoreCase(UUID o1, String n, UUID o2, String c, Pageable p);
    Optional<Product> findByOrganizationIdAndCodeIgnoreCase(UUID org, String code);
    List<Product> findByOrganizationIdAndStatus(UUID org, String status);
    List<Product> findByOrganizationId(UUID org);
    org.springframework.data.domain.Page<Product> findByOrganizationId(UUID org, Pageable pageable);
    long countByOrganizationId(UUID org);

    @Query("select p from Product p where p.organizationId = :org and (lower(p.name) like lower(concat('%', :q, '%')) or lower(p.code) like lower(concat('%', :q, '%')) or lower(p.description) like lower(concat('%', :q, '%')))")
    Page<Product> search(@Param("org") UUID org, @Param("q") String q, Pageable p);
}
