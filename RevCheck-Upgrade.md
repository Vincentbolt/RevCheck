# RevCheck upgrade · 31 December 2026

## Choose one archive

The full release is a clean source tree. Use it for a new checkout. The patch is an overlay for the supplied RevCheck-Updated-with-Theme-Toggle.zip only. Both contain this guide and the product review. RevCheck-Update.md and the original README test notes describe earlier releases.

1. Back up the existing source, environment files, database and uploaded documents. Check local edits against the manifest below.
2. Extract to a temporary location. For an existing installation, copy the **contents** of the patch's RevCheck folder into the project folder containing docker-compose.yml. Merge directories and overwrite only the listed files. Avoid an extra nested RevCheck folder. Keep the existing .env, frontend environment overrides, volume names and Compose project name.
3. Rebuild both services. Deploy the backend first if deploying separately. This update adds an endpoint and has no new migration, dependency or environment requirement. A frontend-only upgrade will miss the new discrepancy filters.
4. Sign in, switch themes, refresh, sign back in and check the dashboard, filters and approvals. Use a test tenant for uploads. If needed, restore both previous application builds together. Keep the data volumes intact.

## Run with Docker Compose

From the project root on an existing installation run `docker compose up -d --build backend frontend`. For a fresh installation copy .env.example to .env, set DB_PASSWORD, JWT_SECRET and PLATFORM_ADMIN_PASSWORD as described there, then run `docker compose up -d --build`. Check `docker compose ps` and `docker compose logs --tail 100 backend`. Open http://localhost:8088. Never use down -v to apply an update.

## Run locally

Use JDK 21, Maven 3.9+, Node 20+ and PostgreSQL 15+. For a new database run `createdb revcheck` with the appropriate PostgreSQL account. Set DB_URL, DB_USERNAME, DB_PASSWORD, JWT_SECRET and PLATFORM_ADMIN_PASSWORD in the backend process environment. A plain Java process may not read the Compose .env file. The default URL is jdbc:postgresql://localhost:5432/revcheck. Use DEMO_SEED=true and DEMO_GENERATE_SAMPLES=true only for local demo data. Demo account details are in README.md.

In one terminal from the project root run

```sh
cd backend
mvn clean package
java -jar target/revcheck-backend.jar
```

In a second terminal from the project root run

```sh
cd frontend
npm ci
npm run typecheck
npm test
npm run build
npm run dev
```

Open http://localhost:5173 with the API running on port 8080. For browser checks from frontend run `npx playwright install chromium` and `npm run test:e2e -- --workers=1` against the seeded local stack. Only on a disposable demo database set REVCHECK_WRITE_TESTS=1 to include the upload test. It creates real records. Use the existing Docker frontend or serve the built dist with SPA fallback and the API proxy configured.

## What changed

- The public website stays dark. The animated order walkthrough, document icons, textured violet backgrounds and geometric login use RevCheck content and support reduced motion. The walkthrough is illustrative. Pricing displays the existing 15% annual reduction.
- The signed-in header retains the saved light or dark choice using rc.theme in browser storage. It survives refresh and sign-out on that browser. It does not sync between devices. Shared controls, charts, tables, focus indicators and navigation adapt to the theme and screen size.
- Four KPIs, a prioritised work queue and two charts form the dashboard overview. Expand More analysis to see secondary reports. Navigation groups collapse, and search remains available on small screens.
- Select up to 20 documents for one customer. The batch uses automatic classification and sequential uploads through the existing API. Single uploads retain manual naming and classification. Keep the page open until completion. Results are held in memory. Retry sends only failed files. If the connection dropped after a commit, check the document list first to avoid duplicates.
- Approval user lookup now uses the existing users route. The discrepancy list applies organisation-scoped department and field filters before pagination. GET /api/v1/discrepancies/fields provides the authorised field list. Existing authentication and schema are unchanged.

## Verification and rollout limits

Frontend typecheck and production build passed. 14 frontend unit tests, 30 backend tests and 9 Chromium tests passed. The browser run used Spring Boot, a disposable PostgreSQL database and a seeded demo owner. It covered login, rejected credentials, anonymous redirects, 23 navigation links, both workspace themes, responsive views from 320 to 1440 pixels, pricing, filtering and batch retry after a simulated 503. Coverage varies by route and viewport.

Maven Central was unreachable during packaging. Java 21 compiled the backend directly with cached dependencies and the tests ran with JUnit. Run the normal Maven package and Docker build in connected staging before release. This source distribution excludes generated binaries. Production deployment, all role combinations, every write operation, external OCR, email, payments and ERP integrations were not verified.

Before production, set DEMO_SEED, DEMO_GENERATE_SAMPLES and PAYMENTS_DEV_MODE to false. Remove demo access, rotate sample secrets, configure TLS and backups, and verify platform administrator access and tenant membership independently. Review the legal text, contact submission, currency handling and integration limits in the product review.

## Exact patch manifest

Paths are relative to the existing RevCheck project root. No files need deletion.

### Replace (25)

- `README.md`
- `backend/src/main/java/com/revcheck/verification/DiscrepancyRepository.java`
- `backend/src/main/java/com/revcheck/verification/VerificationController.java`
- `frontend/src/components/AuthShell.tsx`
- `frontend/src/components/ChartKit.tsx`
- `frontend/src/components/DataTable.tsx`
- `frontend/src/components/ui.tsx`
- `frontend/src/index.css`
- `frontend/src/layouts/AppLayout.tsx`
- `frontend/src/pages/Activity.tsx`
- `frontend/src/pages/Dashboard.tsx`
- `frontend/src/pages/Integrations.tsx`
- `frontend/src/pages/Workspace.tsx`
- `frontend/src/pages/approvals/Approvals.tsx`
- `frontend/src/pages/documents/Documents.tsx`
- `frontend/src/pages/public/Faq.tsx`
- `frontend/src/pages/public/Features.tsx`
- `frontend/src/pages/public/Landing.tsx`
- `frontend/src/pages/public/Pricing.tsx`
- `frontend/src/pages/public/ProductDemo.tsx`
- `frontend/src/pages/public/PublicShell.tsx`
- `frontend/src/pages/verification/Discrepancies.tsx`
- `frontend/src/pages/verification/RiskOverview.tsx`
- `frontend/src/styles/home.css`
- `frontend/src/styles/landing.css`

### Add (7)

- `RevCheck-Product-Review.md`
- `RevCheck-Upgrade.md`
- `frontend/e2e/marketing.spec.ts`
- `frontend/e2e/workspace.spec.ts`
- `frontend/public/grain.svg`
- `frontend/src/components/OrderMotif.tsx`
- `frontend/src/styles/night.css`
