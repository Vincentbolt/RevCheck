# Changelog

All notable changes to RevCheck are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses semantic versioning.

## [1.0.0] — 2026-12-30

### Added
- **Authentication & multi-tenancy**: JWT access/refresh tokens with session revocation and rotation, BCrypt passwords,
  lockout after repeated failures, TOTP multi-factor authentication, email verification, invitations, password reset,
  organisation switching, per-role permission matrix enforced server-side (Owner, Admin, Sales Manager, Estimation
  Engineer, Production Manager, Quality Engineer, Finance Manager, Procurement Manager, Reviewer, Auditor, Platform Admin).
- **Commercial master data**: customers (contacts, pricing agreements, customer intelligence), products (revisions, BOM,
  customer part mappings, CSV import/export), materials, quotations with versions, approval, PDF export and expiry.
- **Purchase orders**: manual entry or creation from extracted documents, revisions, line costs, production status,
  duplicate detection, link to quotation, approval submission, sales-order creation on approval.
- **Document intelligence**: PDF, scanned PDF, Excel, CSV, Word, image and email upload; text extraction; duplicate
  detection by SHA-256; versions; async extraction jobs with retries; per-field confidence, source text and human
  correction; AI providers (OpenAI/Azure OpenAI-compatible, Anthropic, Gemini, local) or a deterministic fixture mode.
- **Verification engine**: deterministic rules for commercial, technical and operational fields; intelligent line
  matching (identifiers → part numbers → fuzzy descriptions); findings with expected/received values, evidence,
  severity, impact type (calculated / estimated / requires confirmation / derived) and routing.
- **Financial engine**: exact decimal arithmetic for exposure, gross profit, margin and margin deterioration;
  profitability snapshots (original / current / actual); configurable default margins.
- **Change requests**: thirteen-state lifecycle with immutable history, costing, internal approval, customer decision,
  invoicing and payment tracking.
- **Unbilled work & recovery**: recovery records for approved work missing from invoices, waiver with audit trail.
- **Invoice reconciliation**: invoices from orders, reconciliation against approved lines and changes, payments.
- **Approvals**: configurable policies (condition, sequential/parallel steps, SLA), escalation, comments, delegation.
- **Reporting**: executive dashboard (15 KPIs, 11 charts), 18 reports with CSV/Excel/PDF export, scheduled reports.
- **RevCheck Copilot**: intent-routed natural-language answers with cited records; clarification-email drafts.
- **Verified ROI**: benefit ledger that only counts finance-verified records.
- **Integrations**: signed webhook outbox with retries, generic REST import connector, secret masking.
- **Subscriptions**: plans, trial, usage metering, billing records, dev payment provider, Razorpay/Stripe webhook
  signature verification (not exercised against live gateways).
- **Platform administration**: organisations, subscriptions, payments, users, AI usage, jobs, support tickets, settings.
- **Demo data**: five fictional organisations with documents, quotations, orders, discrepancies, change requests,
  invoices and recovery scenarios, plus generated sample PDFs/CSVs.
- **Frontend**: React application preserving the reference design system (dark canvas, violet brand, zero radius,
  hairline borders, Figtree/Inter + JetBrains Mono, scroll reveals and entrance animations) with ~50 pages.
- **Operations**: Flyway migrations, OpenAPI/Swagger, actuator health, Docker Compose, start/stop scripts for
  Windows/Linux/macOS, CI workflow, Prometheus/Grafana configuration.

### Known limitations
- See README → "Implementation status and limitations". ERP/accounting connectors beyond the generic REST import,
  live payment gateway tests and external email delivery (requires SMTP credentials) were not executed in this build.
