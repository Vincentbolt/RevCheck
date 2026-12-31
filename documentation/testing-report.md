# Testing report (2026-12-30)

| Suite | Command | Result |
|---|---|---|
| Backend unit tests | `mvn test` | 26 run, 0 failures, 0 errors, 0 skipped |
| Frontend unit tests | `npx vitest run` | 14 passed (format helpers, UI primitives, API client) |
| Frontend build | `npx vite build` | Success |
| Frontend type check | `npx tsc --noEmit` | 41 errors in 10 files (see README) |
| API smoke test | custom script against running backend | 76/77 read endpoints 200; exports 200; cross-tenant 404 |
| Browser checks | — | Not performed beyond loading the login page |
| Playwright e2e | `npm run test:e2e` | Not executed |
| Integration tests (Testcontainers) | — | Not written |

Defects found and fixed during testing: session insert with NULL refresh-token hash; immutable authority list in the JWT
filter; extraction sweeper writing usage rows to the wrong tenant; sample CSV uploads typed as PDF; misplaced SQL
parentheses in the dashboard; report cost subquery referencing a non-existent column; optimistic-lock failure on session
save; line matcher preferring an identical description over a product identifier; higher received prices recorded as
positive exposure; Indian digit grouping applied to non-INR currencies.
