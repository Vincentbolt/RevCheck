package com.revcheck.customer;

import com.revcheck.customer.entity.PricingAgreement;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface PricingAgreementRepository extends JpaRepository<PricingAgreement, UUID> {
    List<PricingAgreement> findByCustomerIdOrderByMinQtyAsc(UUID customerId);
    List<PricingAgreement> findByCustomerIdAndProductIdOrderByMinQtyAsc(UUID customerId, UUID productId);
    void deleteByCustomerId(UUID customerId);
}
