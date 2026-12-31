package com.revcheck.approvals;

import java.util.UUID;

/** Raised when an approval flow completes. Domain services react to it (approve/reject their entity). */
public record ApprovalCompletedEvent(UUID organizationId, String entityType, UUID entityId, boolean approved, String comment) {}
