# Architecture

Modular monolith: one Spring Boot application, one PostgreSQL database, package-per-module
(`com.revcheck.authentication`, `organization`, `customer`, `product`, `quotation`, `orders`, `documents`, `intelligence`,
`verification`, `financial`, `changes`, `recovery`, `approvals`, `reporting`, `subscription`, `integrations`,
`administration`, `demo`, `security`, `common`).

```
React (Vite)  ──/api/v1──▶  Spring Security (JWT filter → TenantContext)  ──▶  Controllers  ──▶  Services (@Transactional)
                                                                        │                         │
                                                                        │                         ├─▶ Spring Data repositories (tenant-scoped)
                                                                        │                         ├─▶ JDBC (dashboard/report SQL)
                                                                        │                         └─▶ Storage (local disk or S3/MinIO)
                                                                        └─▶ Async jobs: extraction, webhooks, escalation, billing, scheduled reports
```

- **Tenancy**: `TenantEntity.organizationId` on every owned row; `TenantAwareRepositoryImpl` restricts `findById`;
  list queries are explicitly `findByOrganizationId…`. The tenant comes from the verified JWT only.
- **Money**: `FinancialCalculator` (BigDecimal, HALF_UP, scale 2 money / 4 quantity / 4 percent). AI never computes
  authoritative amounts; estimated or confirmation-required impacts are typed as such.
- **Verification**: `VerificationEngine` is pure (inputs → findings). `LineMatcher` orders matches by identifier,
  part number, customer part number, then fuzzy description.
- **AI**: `AiProvider` interface with OpenAI-compatible, Anthropic, Gemini and fixture implementations; prompts are
  versioned (`PromptCatalog`), output is schema-validated, usage and cost are recorded per call.
- **Approval outcomes** are published as application events and consumed by quotation, order and change services.
- **Background work**: `@Async("jobExecutor")` for per-document extraction and webhook delivery; `@Scheduled` for the
  extraction sweeper, webhook retries, approval escalation, quotation expiry, billing and scheduled reports. Every job
  runs under the owning organisation's tenant context.
