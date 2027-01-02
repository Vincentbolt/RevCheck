package com.revcheck.changes;

import com.revcheck.common.api.ApiResponse;
import com.revcheck.common.exception.ApiException;
import com.revcheck.common.service.SequenceService;
import com.revcheck.security.UserPrincipal;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1")
public class BuyerReviewController {
    private final JdbcTemplate db;
    private static final String ALLOW="(hasAuthority('perm:*') or hasAuthority('perm:changes:approve')) and @usageService.allowed('CHANGE_MANAGEMENT')";
    private static final String OPEN="""
            from buyer_reviews b join change_requests c on c.id=b.change_id and c.organization_id=b.organization_id
            where b.token_hash=? and b.expires_at>now() and b.revoked_at is null and b.responded_at is null
              and c.status='CUSTOMER_APPROVAL_PENDING' and c.version=b.change_version
            """;

    @PostMapping("/change-requests/{id}/review-link")
    @PreAuthorize(ALLOW)
    @Transactional
    public ApiResponse<Map<String,String>> issue(@PathVariable UUID id) {
        var user=UserPrincipal.current();
        var versions=db.queryForList("""
                select version from change_requests where id=? and organization_id=?
                  and status='CUSTOMER_APPROVAL_PENDING' and proposed_price is not null for update
                """, Long.class,id,user.organizationId());
        if (versions.isEmpty()) throw ApiException.notFound("Pending change");
        revoke(id);
        String key=SequenceService.randomToken();
        db.update("""
                insert into buyer_reviews(id,organization_id,change_id,change_version,token_hash,created_by)
                values(?,?,?,?,?,?)
                """, UUID.randomUUID(),user.organizationId(),id,versions.get(0),SequenceService.sha256(key),user.userId());
        return ApiResponse.ok(Map.of("token",key));
    }

    @DeleteMapping("/change-requests/{id}/review-link")
    @PreAuthorize(ALLOW)
    public ApiResponse<Boolean> revoke(@PathVariable UUID id) {
        db.update("update buyer_reviews set revoked_at=now() where organization_id=? and change_id=? and revoked_at is null and responded_at is null",
                UserPrincipal.current().organizationId(),id);
        return ApiResponse.ok(true);
    }

    @GetMapping("/change-requests/{id}/review-link")
    @PreAuthorize(ALLOW)
    public ApiResponse<List<Map<String,Object>>> history(@PathVariable UUID id) {
        return ApiResponse.ok(db.queryForList("""
                select b.id,b.expires_at,b.responded_at,b.approved,b.signer,b.response,
                (b.change_version=c.version and c.status='CUSTOMER_APPROVAL_PENDING') as current_terms
                from buyer_reviews b join change_requests c on c.id=b.change_id
                where b.organization_id=? and b.change_id=? and b.revoked_at is null
                order by b.created_at desc limit 10
                """,UserPrincipal.current().organizationId(),id));
    }

    public record View(@NotBlank @Size(max=100) String token) {}
    public record Reply(@NotBlank @Size(max=100) String token,@NotNull Boolean approved,
                        @NotBlank @Size(max=100) String signer,@NotBlank @Size(max=400) String response) {}

    @PostMapping("/buyer-review/view")
    public ApiResponse<Map<String,Object>> view(@Valid @RequestBody View input) {
        var rows=db.queryForList("select c.number,c.title,c.currency,c.proposed_price,c.customer_message,b.expires_at "+OPEN,
                SequenceService.sha256(input.token()));
        if (rows.isEmpty()) throw ApiException.notFound("Active review link");
        return ApiResponse.ok(rows.get(0));
    }

    // A bearer can submit evidence once. Only a workspace approver can authorize the change.
    @PostMapping("/buyer-review/respond")
    @Transactional
    public ApiResponse<Boolean> respond(@Valid @RequestBody Reply reply) {
        var rows=db.queryForList("select b.id "+OPEN+" for update of c,b",UUID.class,SequenceService.sha256(reply.token()));
        if (rows.isEmpty()) throw ApiException.notFound("Active review link");
        int count=db.update("""
                update buyer_reviews set approved=?,signer=?,response=?,responded_at=now()
                where id=? and responded_at is null and revoked_at is null and expires_at>clock_timestamp()
                """,reply.approved(),reply.signer().strip(),reply.response().strip(),rows.get(0));
        if (count!=1) throw ApiException.notFound("Active review link");
        return ApiResponse.ok(true);
    }
}
