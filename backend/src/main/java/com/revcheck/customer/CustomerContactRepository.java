package com.revcheck.customer;

import com.revcheck.customer.entity.CustomerContact;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface CustomerContactRepository extends JpaRepository<CustomerContact, UUID> {
    List<CustomerContact> findByCustomerIdOrderByIsPrimaryDesc(UUID customerId);
    void deleteByCustomerId(UUID customerId);
}
