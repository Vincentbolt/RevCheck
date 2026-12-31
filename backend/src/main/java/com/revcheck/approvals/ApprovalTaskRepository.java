package com.revcheck.approvals;

import com.revcheck.approvals.entity.ApprovalTask;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface ApprovalTaskRepository extends JpaRepository<ApprovalTask, UUID> {
    List<ApprovalTask> findByFlowIdOrderByStepIndexAsc(UUID flowId);
    List<ApprovalTask> findByFlowIdAndStatus(UUID flowId, String status);
    List<ApprovalTask> findByStatusAndDueAtBefore(String status, java.time.Instant before);

    @Query("select t from ApprovalTask t where t.status in ('PENDING','ESCALATED') and t.flowId in (select f.id from ApprovalFlow f where f.organizationId = :org) order by t.createdAt desc")
    List<ApprovalTask> openForOrganization(@Param("org") UUID org);
}
