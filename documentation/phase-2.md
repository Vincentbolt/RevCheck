# RevCheck | Phase 2 release guide

**Scope** • Source update for [Vincentbolt/RevCheck at 05ed880](https://github.com/Vincentbolt/RevCheck/tree/05ed880e605e2972498b42a6ec26df2ce7b0ec4b). No changes to GitHub, hosted infrastructure, your local database or customer documents. No SQL migration or package additions. No production credentials are included.

## Choose one ZIP

- **Existing checkout** — The patch starts at repository root. Extract over the root containing backend, frontend and docker-compose.yml. Merge folders. Keep .git, .env, uploads and your existing local configuration. Do not replace entire directories with partial patch directories.
- **Fresh copy** — Extract the full ZIP to a new folder. Open the enclosed RevCheck directory. It contains source, examples, tests and sample files. Git history, dependency folders, database records, uploads and build output are excluded. Use a Git clone plus the patch if you want to retain history.

### Apply safely in Windows PowerShell

Save the patch in Downloads. Stop any local development sessions first. Confirm that your checkout has no pending changes and matches the audited commit. If it differs, review differences before merging.

```powershell
Set-Location 'D:\RevCheck-v1.0.0\RevCheck'
if ((git rev-parse HEAD) -ne '05ed880e605e2972498b42a6ec26df2ce7b0ec4b') { throw 'Review the base commit first.' }
if (git status --porcelain) { throw 'Preserve your current edits first.' }
git switch -c deployment/phase-2
if ($LASTEXITCODE -ne 0) { throw 'Could not create a review branch.' }
Expand-Archive -LiteralPath "$HOME\Downloads\RevCheck-Phase-2-Patch.zip" -DestinationPath . -Force
git status --short
git diff --check
```

Compare the file list below with the status output, including new files. The existing .env is intentionally untouched. No push or deployment command is included.

## Existing native PostgreSQL installation

Keep your working connection and upload directory. Review the new .env.example. Leave SPRING_PROFILES_ACTIVE and PORT unset locally. Set SERVER_PORT=8080 and use the default Vite address http://localhost:5173. Use EMAIL_MODE=log and REQUIRE_EMAIL_VERIFICATION=false for offline development. Set BOOTSTRAP_ADMIN=true with an explicit email and strong password if creating a new platform administrator. With local demo seeding enabled, explicit credentials can also initialize an admin. Existing accounts are never promoted or reset by the bootstrap. Change old published passwords through authenticated account management. Do not upload the local database as a public demo.

A fresh native installation needs full JDK 21, Maven 3.9, Node 24 with npm and PostgreSQL 17. Create a dedicated database named revcheck. Copy .env.example to .env only for a new setup. Fill DB_USERNAME, DB_PASSWORD, JWT_SECRET and administrator settings. Use a separate random JWT secret for each environment. The PowerShell launcher reads literal KEY=VALUE lines without surrounding quotes.

```powershell
.\scripts\start-revcheck.ps1
Invoke-RestMethod http://localhost:8080/actuator/health
```

Wait for UP. Visit http://localhost:5173/login. Use an organization owner for the customer dashboard and the platform account for /admin. To stop this checkout run .\scripts\stop-revcheck.ps1. The updated launcher runs npm ci, which rebuilds the installed dependency directory. Use -SkipBuild only after a successful build.

## New laptop with Docker Desktop

Use a separate fresh checkout without a native .env. From the repository root, generate local secrets once. The helper refuses to overwrite an existing .env.

```powershell
.\scripts\new-local-env.ps1
docker compose config --quiet
if ($LASTEXITCODE -ne 0) { throw 'Check Docker and .env' }
docker compose up -d --build
docker compose ps
Invoke-RestMethod http://localhost:8088/actuator/health
```

Wait for UP and visit http://localhost:8088. Register an organization using a fictional account for this local evaluation. Find separate admin credentials in the private .env. The database and files use Docker named volumes. Running docker compose stop preserves them. Avoid volume deletion. For optional MinIO, create a private bucket before uploading and supply matching S3 credentials. Default Compose uses local volume storage.

## What changed and why

| Area | Behavior |
|---|---|
| Hosting | PORT wins over SERVER_PORT, then 8080. A production initializer rejects unsafe settings before database initialization. The Blueprint separates static and API services with manual deployment triggers. |
| Access | Explicit admin bootstrap can run with seeding off. Admin login, MFA completion and refresh support sessions without a tenant. Organization routes remain separate. Production blocks local demo identities on sign-in and refresh. |
| Registration | With verification required, POST /api/v1/auth/register returns data.verificationRequired=true without session tokens. Verify by email, then log in. The UI handles pending verification and resend. The native default preserves immediate login. |
| Mail | Account emails and queued sales enquiries use the same transport. Resend uses HTTPS with timeouts. Sales retries reuse a stable idempotency key. Local log mode and SMTP remain available. |
| Storage | Only one storage backend is active. S3 region is configurable. Content access requires document read permission. The signed URL still requires a session. Use the authenticated client for file previews. |
| Frontend | Vite removes trailing API slashes. Public builds omit demonstration credentials and protected API documentation shortcuts. Local development still uses the Vite proxy. |
| Operations | Root Docker context uses an allowlist. Compose forwards storage settings, binds web access to loopback and installs the health probe. The backend heap target is 55% of container RAM. Windows scripts match the selected ports and stop only verified checkout processes. |

## Cloud configuration reference for the next phase

Use render.yaml with deployment/production.env.example as a checklist. Keep all actual secrets in backend environment settings. The Blueprint does not create a database, bucket, provider account or DNS record. Review assigned hostnames and service eligibility before activating it.

- The backend uses the root Docker context and deployment/docker/backend.Dockerfile. Select the prod profile and keep the five unsafe flags false. The health path is /actuator/health. The Blueprint generates JWT_SECRET. Preserve it between restarts.
- Set APP_BASE_URL and CORS_ALLOWED_ORIGINS to the same exact frontend HTTPS origin without a trailing slash. Build the static frontend with VITE_API_BASE_URL=https://<actual-api-host>/api. Never put credentials in VITE_ variables. Rebuild if the API hostname changes.
- Use an empty dedicated PostgreSQL 17 database. Supply DB_USERNAME and DB_PASSWORD separately. DB_URL should look like jdbc:postgresql://<host>:5432/<database>?sslmode=verify-full&sslfactory=org.postgresql.ssl.DefaultJavaSSLFactory for a provider trusted by the JVM. Confirm the certificate chain and hostname before using it. No disabling TLS verification to resolve failures.
- Set S3_ENDPOINT to the HTTPS object endpoint, S3_REGION to the provider's signing region and provide private bucket name, access key and secret. Test upload, revisions, cross-organization denial, download after redeploy and deletion on synthetic files.
- Use an administrator email you control and a unique random password of 16–72 ASCII characters containing letters and digits. After confirming first login, set BOOTSTRAP_ADMIN=false in the Blueprint and service and remove the password from hosting secrets. Remove the corresponding credential prompts from the Blueprint at that time. Bootstrap does not rotate an existing password.
- EMAIL_MODE=resend requires RESEND_API_KEY, EMAIL_FROM on a verified sender domain and SALES_INBOX. Without a verified domain, Resend test delivery is limited to your own account address. Do not promise public signups yet. Verify delivery, spam placement, reset links and sales retries. A domain may cost money. The app also supports SMTP with STARTTLS on compatible hosts.
- The limiter and authentication events use the direct peer address. Forwarded headers are deliberately ignored. A reverse proxy may cause shared limits. Validate the actual proxy chain and configure trusted forwarding or an edge limiter before inviting multiple users. The limiter and pre-MFA challenges remain per-process.
- Use fresh synthetic data. Review historical credentials, saved sessions and file ownership before any restore. Keep payment callbacks and customer-data AI off until separately validated. Existing local demo data is never copied by applying the patch.

## Verification record

- 43 backend tests passed using Java 21 source and target flags with Maven in an isolated environment missing standard release metadata. The POM stays unchanged. Run mvn clean verify under a full JDK 21.
- 18 frontend tests, TypeScript and Vite production build passed. Checked the compiled API host and absence of the two demo passwords.
- Disposable PostgreSQL 17, seven migrations, server port precedence, CORS, login and refresh, logout, admin versus customer authorization, verification before login, sales submission and email capture were exercised. Restart with a changed bootstrap password retained the original login.
- A local test double handled S3 upload and byte-for-byte download. SMTP used a local capture server. The Resend request and missing receipt behavior were tested with mock HTTP responses. An unsafe prod startup stopped before Flyway. YAML syntax was parsed locally.
- Pending checks include Docker builds and Compose, Windows execution, full JDK build, browser end-to-end flows, cloud credentials, actual mail and object storage, real proxy behavior, MFA recovery, large uploads, database restore, provider eligibility and live deployment. A free sleeping backend can delay scheduled work. No public URL exists yet.

## Local regression checks

```powershell
Push-Location backend
mvn clean verify
Pop-Location
Push-Location frontend
npm ci
npm run typecheck
npm test
npm run build
Pop-Location
```

Before committing, ensure git status contains only the intended project changes. Review any ignored or previously tracked secrets separately. Never commit .env or customer records. To roll back before publication, preserve your work on the review branch, then switch back to the original branch. This patch adds no migration. Running the application on an older database may still apply pre-existing migrations, so retain a backup.

## Provider documentation

[Render Blueprint](https://render.com/docs/blueprint-spec) · [Render free limits](https://render.com/docs/free) · [PostgreSQL TLS](https://jdbc.postgresql.org/documentation/ssl/) · [Neon S3 compatibility](https://neon.com/docs/storage/overview) · [Resend sender restrictions](https://resend.com/docs/api-reference/errors)

## Exact file list

### Add (12)

- `.dockerignore`
- `backend/src/main/java/com/revcheck/ProductionSettings.java`
- `backend/src/main/java/com/revcheck/organization/ResendMailer.java`
- `backend/src/test/java/com/revcheck/ProductionSettingsTest.java`
- `backend/src/test/java/com/revcheck/organization/ResendMailerTest.java`
- `deployment/compose.env.example`
- `deployment/production.env.example`
- `documentation/phase-2.md`
- `frontend/src/vite-env.d.ts`
- `frontend/tests/registration.test.ts`
- `render.yaml`
- `scripts/new-local-env.ps1`

### Replace (32)

- `.env.example`
- `.github/workflows/ci.yml`
- `.gitignore`
- `README.md`
- `backend/src/main/java/com/revcheck/RevcheckApplication.java`
- `backend/src/main/java/com/revcheck/authentication/AuthController.java`
- `backend/src/main/java/com/revcheck/authentication/AuthDtos.java`
- `backend/src/main/java/com/revcheck/authentication/AuthService.java`
- `backend/src/main/java/com/revcheck/common/exception/GlobalExceptionHandler.java`
- `backend/src/main/java/com/revcheck/demo/DemoDataSeeder.java`
- `backend/src/main/java/com/revcheck/documents/DocumentController.java`
- `backend/src/main/java/com/revcheck/documents/S3Storage.java`
- `backend/src/main/java/com/revcheck/documents/StorageService.java`
- `backend/src/main/java/com/revcheck/organization/AuditService.java`
- `backend/src/main/java/com/revcheck/organization/EmailService.java`
- `backend/src/main/java/com/revcheck/sales/SalesRequests.java`
- `backend/src/main/java/com/revcheck/security/JwtAuthenticationFilter.java`
- `backend/src/main/java/com/revcheck/security/RateLimitFilter.java`
- `backend/src/main/resources/application.yml`
- `deployment/docker/backend.Dockerfile`
- `deployment/docker/frontend.Dockerfile`
- `docker-compose.yml`
- `frontend/src/api/client.ts`
- `frontend/src/layouts/AppLayout.tsx`
- `frontend/src/pages/auth/Login.tsx`
- `frontend/src/pages/auth/Register.tsx`
- `frontend/src/pages/auth/VerifyEmail.tsx`
- `frontend/src/pages/public/PublicShell.tsx`
- `frontend/src/stores/auth.ts`
- `frontend/vite.config.ts`
- `scripts/start-revcheck.ps1`
- `scripts/stop-revcheck.ps1`
