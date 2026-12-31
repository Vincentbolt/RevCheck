package com.revcheck.approvals;

import com.revcheck.approvals.entity.Delegation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface DelegationRepository extends JpaRepository<Delegation, UUID> {
    List<Delegation> findByFromUserIdAndStartAtBeforeAndEndAtAfter(UUID fromUserId, Instant start, Instant end);
    List<Delegation> findByOrganizationIdOrderByCreatedAtDesc(UUID org);
}
