# Implementation status

Legend: ✅ implemented and exercised · ◐ implemented, not fully exercised · ○ not implemented

| Area | Status | Notes |
|---|---|---|
| Auth (JWT, refresh rotation, revocation, lockout, MFA, verification, invitations) | ✅ | Login, me, sessions exercised via API |
| Roles & tenant isolation | ✅ | Cross-tenant request returns 404 |
| Organisation / team / departments / invitations | ✅ API | Pages written, not rendered |
| Customers, products, materials, quotations | ✅ API | CRUD exercised through the seeder and read endpoints |
| Document upload, versions, duplicate detection, extraction | ✅ API | Browser upload unconfirmed |
| AI providers (OpenAI-compatible, Anthropic, Gemini, local) + fixture mode | ◐ | Only fixture mode executed; no external provider called |
| Verification engine (rules, matching, severity, impact type) | ✅ | Unit tests + seeded data |
| Financial engine | ✅ | Acceptance example asserted in tests |
| Change requests (13 states, history, costing, decisions) | ✅ API | |
| Unbilled work, recovery, invoice reconciliation, payments | ✅ API | |
| Verified ROI ledger | ✅ API | |
| Approvals (policies, SLA, escalation, delegation) | ✅ API | Escalation job not observed firing |
| Dashboard & 18 reports, exports, schedules | ◐ | Exports OK; `from` filter broken; schedules not emailed (no SMTP) |
| Copilot | ✅ | Deterministic intents; AI-assisted path not exercised |
| Subscriptions, usage, billing | ✅ API | Dev payment provider only |
| Webhooks, REST import | ◐ | Signature code present; no live receiver tested |
| Platform admin console | ○→◐ | Login blocked (NO_ORGANIZATION); untested |
| Frontend pages | ◐ | Build passes; 41 type errors; not visually verified |
| Docker, CI, monitoring | ◐ | Written, not executed |
| Integration tests (Testcontainers) | ○ | Not written |
