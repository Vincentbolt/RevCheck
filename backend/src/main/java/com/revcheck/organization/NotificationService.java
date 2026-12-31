package com.revcheck.organization;

import com.revcheck.authentication.MembershipRepository;
import com.revcheck.common.context.TenantContext;
import com.revcheck.common.exception.ApiException;
import com.revcheck.organization.entity.Notification;
import com.revcheck.security.Role;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class NotificationService {
    private final NotificationRepository repository;
    private final MembershipRepository memberships;
    private final EmailService email;

    @Transactional
    public void push(UUID userId, String type, String title, String message, String link) {
        Notification n = new Notification();
        n.setUserId(userId);
        n.setType(type);
        n.setTitle(title);
        n.setMessage(message);
        n.setLink(link);
        repository.save(n);
        email.sendIfEnabled(userId, title, message, link);
    }

    /** Notify every active member of an organization holding one of the given roles. */
    @Transactional
    public int pushRoles(UUID organizationId, List<String> roles, String type, String title, String message, String link) {
        int[] sent = {0};
        TenantContext.runAs(organizationId, () -> {
            for (var m : memberships.findByOrganizationId(organizationId)) {
                if (m.isActive() && roles.contains(m.getRole())) {
                    Notification n = new Notification();
                    n.setUserId(m.getUserId());
                    n.setType(type);
                    n.setTitle(title);
                    n.setMessage(message);
                    n.setLink(link);
                    repository.save(n);
                    email.sendIfEnabled(m.getUserId(), title, message, link);
                    sent[0]++;
                }
            }
        });
        return sent[0];
    }

    @Transactional(readOnly = true)
    public long unread(UUID userId) { return repository.countByUserIdAndReadAtIsNull(userId); }

    @Transactional(readOnly = true)
    public Page<Notification> list(UUID userId, Pageable pageable) { return repository.findByUserIdOrderByCreatedAtDesc(userId, pageable); }

    @Transactional
    public void markRead(UUID userId, UUID notificationId) {
        Notification n = repository.findById(notificationId).orElseThrow(() -> ApiException.notFound("Notification"));
        if (!n.getUserId().equals(userId)) throw ApiException.forbidden("Not your notification");
        n.setReadAt(Instant.now());
    }

    @Transactional
    public long markAllRead(UUID userId) {
        List<Notification> unread = repository.findByUserIdAndReadAtIsNull(userId);
        unread.forEach(n -> n.setReadAt(Instant.now()));
        return unread.size();
    }

    public static List<String> roles(Role... roles) {
        return java.util.Arrays.stream(roles).map(Enum::name).toList();
    }
}
