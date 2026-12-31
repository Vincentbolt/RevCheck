package com.revcheck.customer;

import com.revcheck.customer.entity.Customer;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CustomerRepository extends JpaRepository<Customer, UUID> {
    Page<Customer> findByOrganizationIdAndNameContainingIgnoreCaseOrOrganizationIdAndCodeContainingIgnoreCase(UUID o1, String n, UUID o2, String c, Pageable p);
    Optional<Customer> findByOrganizationIdAndCodeIgnoreCase(UUID org, String code);
    Optional<Customer> findByOrganizationIdAndNameIgnoreCase(UUID org, String name);
    boolean existsByOrganizationIdAndCodeIgnoreCase(UUID org, String code);
    List<Customer> findByOrganizationId(UUID org);
    Page<Customer> findByOrganizationId(UUID org, Pageable pageable);
    long countByOrganizationId(UUID org);

    @Query("select count(p) from com.revcheck.orders.entity.PurchaseOrder p where p.organizationId = :org and p.customerId = :customer")
    long countOrders(@Param("org") UUID org, @Param("customer") UUID customer);
}
