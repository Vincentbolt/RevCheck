package com.revcheck.documents;

import com.revcheck.documents.entity.Document;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DocumentRepository extends JpaRepository<Document, UUID>, org.springframework.data.jpa.repository.JpaSpecificationExecutor<Document> {
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select d from Document d where d.id = :id and d.organizationId = :org")
    Optional<Document> lockCurrent(@Param("id") UUID id, @Param("org") UUID org);

    Page<Document> findByOrganizationIdOrderByCreatedAtDesc(UUID org, Pageable pageable);
    Optional<Document> findFirstByOrganizationIdAndSha256OrderByCreatedAtAsc(UUID org, String sha256);
    List<Document> findByOrganizationIdAndPurchaseOrderId(UUID org, UUID purchaseOrderId);
    List<Document> findByOrganizationIdAndStatus(UUID org, String status);

    @Query("select d from Document d where d.organizationId = :org and (lower(d.name) like lower(concat('%', :q, '%')) or lower(d.originalFilename) like lower(concat('%', :q, '%')) or lower(coalesce(d.category,'')) like lower(concat('%', :q, '%')))")
    Page<Document> search(@Param("org") UUID org, @Param("q") String q, Pageable pageable);
}
