package com.revcheck.common;

import com.revcheck.common.exception.ApiException;
import com.revcheck.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import java.util.*;

@Service
@RequiredArgsConstructor
public class PackSizes {
    private final JdbcTemplate jdbc;
    public record Pack(int pieces, String evidence) {}

    public Map<String,Pack> list(UUID customer) {
        var org = UserPrincipal.current().organizationId();
        Map<String,Pack> result = new TreeMap<>();
        jdbc.query("select part,pieces,evidence from customer_pack_sizes where organization_id=? and customer_id=?",
                rs -> { result.put(rs.getString(1), new Pack(rs.getInt(2),rs.getString(3))); },org,customer);
        return result;
    }

    public void update(UUID customer, String code, Integer pieces, String evidence) {
        var user = UserPrincipal.current();
        var org = user.organizationId();
        String part = code.strip();
        if (!Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from customers where organization_id=? and id=?)",
                Boolean.class,org,customer))) throw ApiException.notFound("Customer");
        if (pieces == null) {
            jdbc.update("delete from customer_pack_sizes where organization_id=? and customer_id=? and part=?",org,customer,part);
            return;
        }
        jdbc.update("""
                insert into customer_pack_sizes(organization_id,customer_id,part,pieces,evidence,updated_by)
                values (?,?,?,?,?,?) on conflict (organization_id,customer_id,part) do update set
                pieces=excluded.pieces,evidence=excluded.evidence,updated_by=excluded.updated_by,updated_at=now()
                """,org,customer,part,pieces,evidence.strip(),user.userId());
    }
}
