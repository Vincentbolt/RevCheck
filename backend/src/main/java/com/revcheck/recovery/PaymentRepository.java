package com.revcheck.recovery;

import com.revcheck.recovery.entity.Payment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface PaymentRepository extends JpaRepository<Payment, UUID> {
    List<Payment> findByInvoiceIdOrderByPaidAtDesc(UUID invoiceId);
    List<Payment> findByOrganizationId(UUID org);
}
