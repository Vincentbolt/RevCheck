package com.revcheck.organization;

import com.revcheck.organization.entity.Department;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DepartmentRepository extends JpaRepository<Department, UUID> {
    List<Department> findByOrganizationIdOrderByCode(UUID organizationId);
    Optional<Department> findByOrganizationIdAndCodeIgnoreCase(UUID organizationId, String code);
}
