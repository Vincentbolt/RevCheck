# Security architecture

- Stateless JWT (HS384, 20-minute access tokens, 30-day rotating refresh tokens bound to revocable sessions), BCrypt(12),
  account lockout after 5 failed sign-ins, TOTP multi-factor authentication, email verification and signed action tokens.
- Role-based authorisation on every endpoint (`@PreAuthorize("hasAuthority('perm:*') or hasAuthority('perm:<code>')")`);
  the client never decides access. Tenant scoping is enforced in the data layer (see architecture.md).
- Uploads validated by extension, content type and size; documents stored outside the web root or in S3; download links are
  short-lived HMAC-signed URLs. Passwords and secrets are never logged; integration secrets are masked in the API.
- Webhook deliveries are signed (`X-RevCheck-Signature`, HMAC-SHA256) and retried with backoff; payment webhooks verify
  provider signatures before recording anything.
- Audit trail of decisions, approvals, corrections and exports; immutable change-request history.
- **Not done**: no penetration test, code audit, ISO/SOC/GDPR certification or external security review has been performed.
  JWT secret rotation, rate limiting beyond the in-memory limiter and a secrets manager are production hardening items.
