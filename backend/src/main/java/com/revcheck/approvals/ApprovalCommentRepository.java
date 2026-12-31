package com.revcheck.approvals;

import com.revcheck.approvals.entity.ApprovalComment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ApprovalCommentRepository extends JpaRepository<ApprovalComment, UUID> {
    List<ApprovalComment> findByFlowIdOrderByCreatedAtAsc(UUID flowId);
}
