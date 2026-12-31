package com.revcheck.common.context;

import com.revcheck.common.entity.BaseEntity;
import com.revcheck.common.entity.TenantEntity;
import jakarta.persistence.EntityManager;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Root;
import org.springframework.data.jpa.repository.support.JpaEntityInformation;
import org.springframework.data.jpa.repository.support.SimpleJpaRepository;

import java.io.Serializable;
import java.util.Optional;
import java.util.UUID;

/**
 * Base repository implementation. For organization-owned entities (TenantEntity subclasses), lookups by id
 * are automatically restricted to the organization on the current tenant context, so a crafted identifier
 * from another organization resolves to "not found". Platform administrators (no tenant context) are unrestricted.
 * List queries are scoped explicitly in each repository (findByOrganizationId…).
 */
public class TenantAwareRepositoryImpl<T extends BaseEntity, ID extends Serializable> extends SimpleJpaRepository<T, ID> {

    private final EntityManager em;
    private final JpaEntityInformation<T, ?> information;
    private final boolean tenantOwned;

    public TenantAwareRepositoryImpl(JpaEntityInformation<T, ?> information, EntityManager em) {
        super(information, em);
        this.information = information;
        this.em = em;
        this.tenantOwned = TenantEntity.class.isAssignableFrom(information.getJavaType());
    }

    @Override
    public Optional<T> findById(ID id) {
        UUID tenant = tenantOwned ? TenantContext.get() : null;
        if (tenant == null) return super.findById(id);
        CriteriaBuilder cb = em.getCriteriaBuilder();
        CriteriaQuery<T> q = cb.createQuery(information.getJavaType());
        Root<T> root = q.from(information.getJavaType());
        q.select(root).where(cb.equal(root.get("organizationId"), tenant), cb.equal(root.get(information.getIdAttribute().getName()), id));
        return em.createQuery(q).getResultList().stream().findFirst();
    }

    @Override
    public boolean existsById(ID id) { return findById(id).isPresent(); }

    @Override
    public T getReferenceById(ID id) { return findById(id).orElseThrow(() -> new jakarta.persistence.EntityNotFoundException("Record not found in your organization")); }
}
