package com.revcheck.verification;

import com.revcheck.verification.entity.BusinessRule;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface BusinessRuleRepository extends JpaRepository<BusinessRule, UUID> {
    List<BusinessRule> findByOrganizationIdOrderByCategoryAscCodeAsc(UUID org);
    List<BusinessRule> findByOrganizationIdAndIsActiveTrue(UUID org);
    Optional<BusinessRule> findByOrganizationIdAndCode(UUID org, String code);
}
