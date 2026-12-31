package com.revcheck.documents.entity;

import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "documents")
public class Document extends TenantEntity {
    @Column(nullable = false)
    private String name;
    @Column(name = "original_filename", nullable = false)
    private String originalFilename;
    private String category; // RFQ, QUOTATION, PURCHASE_ORDER, ...
    @Column(name = "content_type")
    private String contentType;
    @Column(name = "size_bytes", nullable = false)
    private long sizeBytes;
    @Column(nullable = false, length = 64)
    private String sha256;
    @Column(name = "storage_key", nullable = false)
    private String storageKey;
    @Column(name = "current_version", nullable = false)
    private int currentVersion = 1;
    @Column(name = "customer_id")
    private UUID customerId;
    @Column(name = "purchase_order_id")
    private UUID purchaseOrderId;
    @Column(name = "quotation_id")
    private UUID quotationId;
    @Column(nullable = false)
    private String status = "UPLOADED"; // UPLOADED, PROCESSING, PROCESSED, FAILED, DUPLICATE
    @Column(name = "is_duplicate", nullable = false)
    private boolean isDuplicate = false;
    @Column(name = "duplicate_of_id")
    private UUID duplicateOfId;
    @Column(name = "page_count")
    private Integer pageCount;
    @Column(name = "uploaded_by")
    private UUID uploadedBy;
    private String notes;
}
