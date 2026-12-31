package com.revcheck.organization;

import com.revcheck.organization.entity.AuditLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.UUID;

public interface AuditLogRepository extends JpaRepository<AuditLog, UUID> {
    Page<AuditLog> findByOrganizationIdOrderByCreatedAtDesc(UUID organizationId, Pageable pageable);

    @Query("select a from AuditLog a where a.organizationId = :org and (:action is null or a.action = :action) " +
           "and (:entityType is null or a.entityType = :entityType) and (:actorId is null or a.actorId = :actorId) " +
           "order by a.createdAt desc")
    Page<AuditLog> search(@Param("org") UUID org, @Param("action") String action, @Param("entityType") String entityType,
                          @Param("actorId") UUID actorId, Pageable pageable);

    Page<AuditLog> findByOrganizationIdIsNullOrderByCreatedAtDesc(Pageable pageable);
}
