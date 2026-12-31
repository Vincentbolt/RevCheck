package com.revcheck.common.entity;

import com.revcheck.common.context.TenantContext;
import jakarta.persistence.Column;
import jakarta.persistence.PrePersist;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;

/**
 * Base for every organization-owned record. Organization isolation is enforced two ways:
 * repositories scope list queries explicitly by organization_id, and TenantAwareRepositoryImpl
 * adds an organization guard to findById/existsById for these entities.
 */
@jakarta.persistence.MappedSuperclass
@Getter
@Setter
public abstract class TenantEntity extends BaseEntity {
    public static final String PLATFORM_TENANT = "00000000-0000-0000-0000-000000000000";

    @Column(name = "organization_id", nullable = false, updatable = false)
    private UUID organizationId;

    @PrePersist
    void assignTenant() {
        if (organizationId == null) {
            UUID tenant = TenantContext.get();
            organizationId = tenant != null ? tenant : java.util.UUID.fromString(PLATFORM_TENANT);
        }
    }
}
