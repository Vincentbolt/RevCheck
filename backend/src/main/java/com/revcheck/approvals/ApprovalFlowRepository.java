package com.revcheck.approvals;

import com.revcheck.approvals.entity.ApprovalFlow;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ApprovalFlowRepository extends JpaRepository<ApprovalFlow, UUID> {
    List<ApprovalFlow> findByEntityTypeAndEntityId(String entityType, UUID entityId);
    Optional<ApprovalFlow> findFirstByEntityTypeAndEntityIdAndStatusOrderByCreatedAtDesc(String entityType, UUID entityId, String status);
    List<ApprovalFlow> findByOrganizationIdAndStatusOrderByCreatedAtDesc(UUID org, String status);
    List<ApprovalFlow> findByOrganizationIdOrderByCreatedAtDesc(UUID org);
}
