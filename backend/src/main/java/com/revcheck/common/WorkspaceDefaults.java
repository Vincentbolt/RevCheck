package com.revcheck.common;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.revcheck.common.api.ApiResponse;
import com.revcheck.common.exception.ApiException;
import com.revcheck.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

@RestController
@RequestMapping("/api/v1/workspace-defaults")
@RequiredArgsConstructor
public class WorkspaceDefaults {
    private final JdbcTemplate jdbc;
    private final PackSizes packs;

    public record SizeInput(@NotBlank @Size(max=120) String part,
                            @NotNull @Min(1) @Max(1000000) @Digits(integer=7,fraction=0) java.math.BigDecimal pieces,
                            @NotBlank @Size(max=160) String evidence) {}

    @GetMapping("/packs/{customer}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:orders:write')")
    public ApiResponse<Map<String,PackSizes.Pack>> sizes(@PathVariable UUID customer) {
        return ApiResponse.ok(packs.list(customer));
    }

    @PutMapping("/packs/{customer}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:settings:write')")
    public ApiResponse<Boolean> setSize(@PathVariable UUID customer, @Valid @RequestBody SizeInput data) {
        packs.update(customer,data.part(),data.pieces().intValueExact(),data.evidence());
        return ApiResponse.ok(true);
    }

    @DeleteMapping("/packs/{customer}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:settings:write')")
    public ApiResponse<Boolean> removeSize(@PathVariable UUID customer, @RequestParam String part) {
        packs.update(customer,part,null,null);
        return ApiResponse.ok(true);
    }

    private final ObjectMapper mapper;
    private static final Set<String> REQUIRED = Set.of("description","quantity","unit","unitPrice");
    private static final Set<String> FIELDS = Set.of("description","quantity","unit","unitPrice","discountPct",
            "partNumber","customerPartNumber","materialGrade","drawingNumber","drawingRevision","tolerances","finish","unitCost");

    @GetMapping("/columns/{kind:order|quote}")
    @PreAuthorize("hasAuthority('perm:*') or (#kind == 'order' and hasAuthority('perm:orders:write')) or (#kind == 'quote' and hasAuthority('perm:quotations:write'))")
    public ApiResponse<Map<String,String>> columns(@PathVariable String kind) throws JsonProcessingException {
        var rows = jdbc.queryForList("select payload::text from workspace_defaults where organization_id=? and kind='CSV' and setting_key=?",
                String.class, UserPrincipal.current().organizationId(), kind);
        Map<String,String> result = rows.isEmpty() ? Map.of() : mapper.readValue(rows.get(0), new TypeReference<>() {});
        return ApiResponse.ok(result);
    }

    @PutMapping("/columns/{kind:order|quote}")
    @PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:settings:write')")
    public ApiResponse<Map<String,String>> save(@PathVariable String kind, @RequestBody Map<String,String> fields) throws JsonProcessingException {
        var user = UserPrincipal.current();
        if (!FIELDS.containsAll(fields.keySet()) || !fields.keySet().containsAll(REQUIRED)
                || fields.values().stream().anyMatch(s -> s == null || s.isBlank() || s.length()>120 || s.chars().anyMatch(Character::isISOControl))
                || new HashSet<>(fields.values()).size()!=fields.size())
            throw ApiException.badRequest("Select unique column names of up to 120 characters for all required fields.");
        jdbc.update("""
                insert into workspace_defaults(organization_id,kind,setting_key,payload,updated_by)
                values (?,'CSV',?,cast(? as jsonb),?)
                on conflict (organization_id,kind,setting_key) do update set
                payload=excluded.payload,updated_by=excluded.updated_by,updated_at=now()
                """,user.organizationId(),kind,mapper.writeValueAsString(fields),user.userId());
        return ApiResponse.ok(fields);
    }
}
