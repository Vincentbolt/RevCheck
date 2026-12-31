package com.revcheck.administration;

import com.revcheck.administration.entity.SupportTicket;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface SupportTicketRepository extends JpaRepository<SupportTicket, UUID> {
    List<SupportTicket> findByOrganizationIdOrderByCreatedAtDesc(UUID org);
    List<SupportTicket> findAllByOrderByCreatedAtDesc();
}
