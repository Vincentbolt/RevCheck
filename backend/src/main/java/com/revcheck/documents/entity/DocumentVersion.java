package com.revcheck.documents.entity;

import com.revcheck.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "document_versions")
public class DocumentVersion extends BaseEntity {
    @Column(name = "document_id", nullable = false)
    private UUID documentId;
    private int version;
    @Column(name = "storage_key", nullable = false)
    private String storageKey;
    @Column(nullable = false, length = 64)
    private String sha256;
    @Column(name = "size_bytes", nullable = false)
    private long sizeBytes;
    @Column(name = "uploaded_by")
    private UUID uploadedBy;
}
