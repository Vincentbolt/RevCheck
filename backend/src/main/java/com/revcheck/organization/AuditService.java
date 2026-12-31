package com.revcheck.organization;

import com.fasterxml.jackson.databind.JsonNode;
import com.revcheck.organization.entity.AuditLog;
import com.revcheck.security.UserPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.util.UUID;

/** Append-only audit logging for every material business event. */
@Service
@RequiredArgsConstructor
public class AuditService {
    private final AuditLogRepository repository;

    @Transactional(propagation = Propagation.REQUIRED)
    public void log(String action, String entityType, UUID entityId, String label, JsonNode before, JsonNode after) {
        UserPrincipal p = UserPrincipal.currentOrNull();
        AuditLog.AuditLogBuilder b = AuditLog.builder()
                .action(action).entityType(entityType).entityId(entityId).entityLabel(label)
                .beforeData(before).afterData(after).ipAddress(currentIp());
        if (p != null) {
            b.organizationId(p.isPlatformAdmin() ? null : p.organizationId()).actorId(p.userId()).actorName(p.name());
        }
        repository.save(b.build());
    }

    /** For background jobs that run without a request but on behalf of an organization. */
    @Transactional(propagation = Propagation.REQUIRED)
    public void logSystem(UUID organizationId, String action, String entityType, UUID entityId, String label, JsonNode after) {
        repository.save(AuditLog.builder().organizationId(organizationId).actorName("System").action(action)
                .entityType(entityType).entityId(entityId).entityLabel(label).afterData(after).build());
    }

    private String currentIp() {
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes sra) {
            HttpServletRequest req = sra.getRequest();
            String fwd = req.getHeader("X-Forwarded-For");
            return fwd != null ? fwd.split(",")[0].trim() : req.getRemoteAddr();
        }
        return null;
    }
}
