package com.revcheck.security;

import java.util.EnumSet;
import java.util.Set;

/** Organization roles supported by RevCheck. PLATFORM_ADMIN operates across tenants. */
public enum Role {
    PLATFORM_ADMIN, OWNER, ADMIN, SALES_MANAGER, ESTIMATION_ENGINEER, PRODUCTION_MANAGER,
    QUALITY_ENGINEER, FINANCE_MANAGER, PROCUREMENT_MANAGER, REVIEWER, AUDITOR;

    public static final String ALL = "*";

    /** Permission codes granted to each role. Enforced server-side via @PreAuthorize. */
    public Set<String> permissions() {
        return switch (this) {
            case PLATFORM_ADMIN -> Set.of(ALL);
            case OWNER, ADMIN -> Set.of(ALL);
            case SALES_MANAGER -> Set.of("dashboard:read", "orders:read", "orders:write", "customers:read", "customers:write",
                    "quotations:read", "quotations:write", "quotations:approve", "documents:read", "documents:write",
                    "discrepancies:read", "discrepancies:write", "changes:read", "changes:write", "changes:approve",
                    "approvals:read", "approvals:decide", "reports:read", "reports:export", "copilot:use", "products:read",
                    "notifications:read", "integrations:read");
            case ESTIMATION_ENGINEER -> Set.of("dashboard:read", "orders:read", "products:read", "products:write", "materials:read",
                    "quotations:read", "quotations:write", "discrepancies:read", "discrepancies:write", "changes:read",
                    "changes:write", "reports:read", "copilot:use", "notifications:read", "customers:read");
            case PRODUCTION_MANAGER -> Set.of("dashboard:read", "orders:read", "products:read", "discrepancies:read",
                    "discrepancies:write", "changes:read", "changes:write", "approvals:read", "approvals:decide",
                    "reports:read", "notifications:read", "customers:read", "documents:read");
            case QUALITY_ENGINEER -> Set.of("dashboard:read", "orders:read", "products:read", "discrepancies:read",
                    "discrepancies:write", "approvals:read", "approvals:decide", "reports:read", "notifications:read",
                    "documents:read", "customers:read");
            case FINANCE_MANAGER -> Set.of("dashboard:read", "orders:read", "customers:read", "discrepancies:read",
                    "discrepancies:write", "recovery:read", "recovery:write", "benefits:verify", "changes:read",
                    "changes:approve", "approvals:read", "approvals:decide", "reports:read", "reports:export",
                    "subscription:read", "notifications:read", "documents:read", "copilot:use");
            case PROCUREMENT_MANAGER -> Set.of("dashboard:read", "orders:read", "products:read", "products:write",
                    "materials:read", "materials:write", "discrepancies:read", "discrepancies:write", "changes:read",
                    "approvals:read", "approvals:decide", "reports:read", "notifications:read", "customers:read");
            case REVIEWER -> Set.of("dashboard:read", "orders:read", "discrepancies:read", "discrepancies:write",
                    "documents:read", "notifications:read", "customers:read", "products:read");
            case AUDITOR -> Set.of("dashboard:read", "orders:read", "customers:read", "products:read", "quotations:read",
                    "documents:read", "discrepancies:read", "changes:read", "recovery:read", "reports:read", "audit:read",
                    "notifications:read", "approvals:read");
        };
    }

    public boolean has(String permission) {
        return permissions().contains(ALL) || permissions().contains(permission);
    }

    public static boolean isValid(String value) {
        return EnumSet.allOf(Role.class).stream().anyMatch(r -> r.name().equals(value));
    }
}
