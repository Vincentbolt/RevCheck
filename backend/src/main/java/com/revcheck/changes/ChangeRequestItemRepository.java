package com.revcheck.changes;

import com.revcheck.changes.entity.ChangeRequestItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ChangeRequestItemRepository extends JpaRepository<ChangeRequestItem, UUID> {
    List<ChangeRequestItem> findByChangeRequestIdOrderBySortOrderAsc(UUID changeRequestId);
    void deleteByChangeRequestId(UUID changeRequestId);
}
