package com.revcheck.product;

import com.revcheck.product.entity.Material;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MaterialRepository extends JpaRepository<Material, UUID> {
    Page<Material> findByOrganizationIdAndNameContainingIgnoreCaseOrOrganizationIdAndCodeContainingIgnoreCase(UUID o1, String n, UUID o2, String c, Pageable p);
    Optional<Material> findByOrganizationIdAndCodeIgnoreCase(UUID org, String code);
    List<Material> findByOrganizationId(UUID org);
    Page<Material> findByOrganizationId(UUID org, Pageable pageable);
    long countByOrganizationId(UUID org);
}
