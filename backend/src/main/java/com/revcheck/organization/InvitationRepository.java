package com.revcheck.organization;

import com.revcheck.organization.entity.Invitation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface InvitationRepository extends JpaRepository<Invitation, UUID> {
    Optional<Invitation> findByTokenHash(String tokenHash);
    List<Invitation> findByOrganizationIdOrderByCreatedAtDesc(UUID organizationId);
    List<Invitation> findByOrganizationIdAndEmailIgnoreCaseAndAcceptedAtIsNull(UUID organizationId, String email);
}
