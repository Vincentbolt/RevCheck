# Database

| Item | Value |
|---|---|
| Engine | PostgreSQL 15+ (tested with PostgreSQL 17) |
| Schema ownership | Flyway — `backend/src/main/resources/db/migration/V1…V5__*.sql` |
| Hibernate mode | `ddl-auto: validate` (the schema is never generated at runtime) |
| Bootstrap | `database/init.sql` (Docker Compose first-run only: enables `pg_trgm`) |
| Backups | `scripts/backup.sh` (`pg_dump -Fc` + document archive) |

## Migrations

| Version | Purpose |
|---|---|
| V1 | Organisations, users, memberships, invitations, sessions, action tokens, audit logs, notifications, delegations, customers, materials, products, BOM, pricing agreements, exchange rates |
| V2 | Quotations/versions/lines, purchase orders/versions/lines, line costs, sales orders, documents/versions, extraction jobs/fields, AI usage & corrections, verification sessions, discrepancies/events, business rules, profitability snapshots, change requests/items/history, invoices/items, revenue recoveries, payments, benefit records, approvals (policies/flows/tasks/comments) |
| V3 | Plans, subscriptions, usage counters, billing records, subscription payments, discount codes, integrations, webhook endpoints/deliveries, sync records, support tickets, job runs, scheduled reports, platform settings |
| V4 | Number sequences (`QT-2026-000123` style document numbering) |
| V5 | `created_at` / `updated_at` backfill for every table |

Multi-tenancy: every organisation-owned table carries `organization_id` with a foreign key to `organizations`.
Row-level access is enforced in the data layer (`TenantAwareRepositoryImpl` + explicit `findByOrganizationId…`
queries) and the tenant context is derived from the verified JWT, never from a request parameter.

Optimistic locking (`version` column) is used on documents that are edited concurrently: quotations, quotation
lines, purchase orders, purchase order lines, discrepancies, approval tasks, change requests.

## Restore

```bash
pg_restore -h localhost -U postgres -d revcheck --clean --if-exists revcheck-db-<stamp>.dump
tar -xzf revcheck-documents-<stamp>.tgz -C backend/data
```
