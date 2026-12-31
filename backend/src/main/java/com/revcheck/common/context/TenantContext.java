package com.revcheck.common.context;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.UUID;

/** Per-thread tenant identifier (set by the JWT filter, or explicitly for jobs/tests). */
public final class TenantContext {
    private static final ThreadLocal<Deque<UUID>> STACK = ThreadLocal.withInitial(ArrayDeque::new);

    private TenantContext() {}

    public static UUID get() {
        Deque<UUID> s = STACK.get();
        return s.isEmpty() ? null : s.peek();
    }

    public static void set(UUID tenant) {
        STACK.get().push(tenant);
    }

    public static void clear() {
        Deque<UUID> s = STACK.get();
        if (!s.isEmpty()) s.pop();
        if (s.isEmpty()) STACK.remove();
    }

    public static UUID require() {
        UUID t = get();
        if (t == null) throw new IllegalStateException("No tenant context on this thread");
        return t;
    }

    /** Runs a block as a specific tenant (used by background jobs and the demo seeder). */
    public static void runAs(UUID tenant, Runnable body) {
        set(tenant);
        try { body.run(); } finally { clear(); }
    }
    /** Value-returning variant of {@link #runAs}. */
    public static <T> T callAs(UUID tenant, java.util.function.Supplier<T> body) {
        set(tenant);
        try { return body.get(); } finally { clear(); }
    }
}
