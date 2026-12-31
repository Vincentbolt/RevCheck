package com.revcheck.authentication;

import com.revcheck.authentication.entity.AuthEvent;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AuthenticationEvents {
    private final AuthEventRepository repository;

    @org.springframework.transaction.annotation.Transactional(propagation = org.springframework.transaction.annotation.Propagation.REQUIRES_NEW)
    public void failedPassword(UUID id, String email, String ip, int threshold, int minutes) {
        var user = em.find(com.revcheck.authentication.entity.User.class, id, jakarta.persistence.LockModeType.PESSIMISTIC_WRITE);
        if (user == null) return;
        user.setFailedLoginCount(user.getFailedLoginCount() + 1);
        if (user.getFailedLoginCount() >= threshold) {
            user.setLockedUntil(java.time.Instant.now().plusSeconds(minutes * 60L));
            user.setFailedLoginCount(0);
        }
        record(id, email, "LOGIN", false, ip, "wrong password");
    }

    private final jakarta.persistence.EntityManager em;

    public void record(UUID userId, String email, String type, boolean success, String ip, String details) {
        AuthEvent e = new AuthEvent();
        e.setUserId(userId);
        e.setEmail(email);
        e.setEventType(type);
        e.setSuccess(success);
        e.setIpAddress(ip);
        e.setDetails(details);
        repository.save(e);
    }
}
