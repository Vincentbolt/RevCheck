package com.revcheck.recovery;

import com.revcheck.recovery.entity.InvoiceItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface InvoiceItemRepository extends JpaRepository<InvoiceItem, UUID> {
    List<InvoiceItem> findByInvoiceIdOrderBySortOrderAsc(UUID invoiceId);
    void deleteByInvoiceId(UUID invoiceId);
}
