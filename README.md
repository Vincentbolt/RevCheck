<p align="center">
  <img src="./frontend/public/favicon.svg" width="92" height="92" alt="RevCheck logo">
</p>

<h1 align="center">RevCheck</h1>

<p align="center"><em>Every commitment, delivery and exception — under control.</em></p>

<p align="center">
  <img alt="Version 1.0.0" src="https://img.shields.io/badge/version-1.0.0-7C3AED">
  <img alt="Java 21" src="https://img.shields.io/badge/Java-21-D97706">
  <img alt="Spring Boot 3.5" src="https://img.shields.io/badge/Spring%20Boot-3.5-4D8E32">
  <img alt="Node.js 20 or newer" src="https://img.shields.io/badge/Node.js-%E2%89%A520-339933">
  <img alt="PostgreSQL 17 in Docker Compose" src="https://img.shields.io/badge/PostgreSQL-17-336791">
  <img alt="18 frontend tests passing" src="https://img.shields.io/badge/frontend%20tests-18%20passing-15803D">
  <img alt="43 backend tests passing" src="https://img.shields.io/badge/backend%20tests-43%20passing-15803D">
</p>

<p align="center"><strong>Order verification and revenue recovery for manufacturers</strong></p>

RevCheck helps sales, engineering and finance teams check customer purchase orders against quotations, price changes to a job and follow approved charges through invoicing and payment.

[Quick start](#quick-start) · [Architecture](#architecture) · [Development](#development) · [Testing](#testing) · [Documentation](#documentation)

## How RevCheck works

A machine shop quotes 500 shafts at ₹500 each. The customer sends a purchase order at ₹480 per shaft and later requests an extra finishing operation. RevCheck helps the team investigate the **₹10,000 price difference** and track the finishing charge separately.

| Stage | What the team does in RevCheck |
| --- | --- |
| **Prepare the quote** | Maintain customer and product records, revise quotations and route them for approval. |
| **Verify the order** | Review extracted fields, link the quotation and compare prices, quantities, materials, drawing revisions and delivery terms. |
| **Resolve discrepancies** | Inspect expected and received values, review financial impact and assign follow-up to the responsible department. |
| **Manage changes** | Estimate additional costs, propose a customer price, obtain internal approval and record the customer's decision. |
| **Reconcile invoices** | Check linked invoice lines, identify omitted approved charges and record payments. |
| **Review outcomes** | Track open issues on the dashboard and verify benefit records before including them in ROI reporting. |

> [!IMPORTANT]
> Financial exposure is an amount to investigate. In the example above, the customer may have negotiated the lower price. Confirm the agreed quotation revision and the actual invoice before reporting a financial benefit.

## Deployment preparation

See [the release guide](documentation/phase-2.md) for separate native and Docker setup, production checks, a list of changed files and remaining cloud tests. The [Render Blueprint](render.yaml) requires a separate database, object storage and email credentials.

## Quick start

Use Docker Desktop with Compose v2 for a local evaluation. Run the following PowerShell commands from the repository root, alongside [docker-compose.yml](docker-compose.yml).

### 1. Configure the environment

Create a local configuration file only if one does not already exist.

```powershell
if (-not (Test-Path .env)) {
    .\scripts\new-local-env.ps1
}
notepad .env
```

Review the [Docker template](deployment/compose.env.example) and set these values before starting the services.

| Variable | Local configuration |
| --- | --- |
| `DB_PASSWORD` | Set a unique password for the PostgreSQL service. |
| `JWT_SECRET` | Generate a random signing secret of at least 64 characters. |
| `PLATFORM_ADMIN_EMAIL` | Choose the administrator email for the initial setup. |
| `PLATFORM_ADMIN_PASSWORD` | Set a separate, strong initial administrator password. |
| `APP_BASE_URL` and `CORS_ALLOWED_ORIGINS` | Set both to `http://localhost:8088` for the default Compose configuration. |
| `S3_SECRET_KEY` | Set a separate random value if Compose requires it while validating the optional MinIO service. |

For a local demo, use `AI_PROVIDER=fixture` and `AI_ALLOW_CUSTOMER_DATA=false`. The built-in parser works with text-based documents without an external AI key. Review extracted fields before using them, especially for scans and unfamiliar document layouts.

### 2. Start the application

Validate the configuration, build the images and check the service status.

```powershell
docker compose config --quiet
if ($LASTEXITCODE -ne 0) { throw "Check the required values in .env." }
docker compose up -d --build
docker compose ps
```

On first startup, PostgreSQL initialises the database and Flyway applies the application migrations. Allow the backend health check to pass before opening the web app.

| Service | Default Compose URL |
| --- | --- |
| Web application | [localhost:8088](http://localhost:8088) |
| REST API base | [localhost:8088/api/v1](http://localhost:8088/api/v1) |
| OpenAPI specification | [localhost:8088/api/docs](http://localhost:8088/api/docs) |
| Health check | [localhost:8088/actuator/health](http://localhost:8088/actuator/health) |

For startup issues, inspect the backend logs locally. Stop the services without deleting the database or document volumes.

```powershell
docker compose logs --tail 100 backend
docker compose stop
```

## Architecture

RevCheck uses a React client and a Spring Boot modular monolith. Business modules share a PostgreSQL database. Uploaded documents use a separate storage layer.

```mermaid
flowchart LR
    A[React workspace] -->|REST| B[Spring Boot API]
    B --> C[Orders and verification]
    B --> D[Changes and approvals]
    B --> E[Invoices and recovery]
    B --> F[Document processing]
    C --> G[(PostgreSQL)]
    D --> G
    E --> G
    F --> G
    F --> H[(Document storage)]
    F -. Optional .-> I[External extraction provider]
```

| Layer | Technology |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, TanStack Query, Zustand, Recharts |
| Backend | Java 21, Spring Boot 3.5, Spring Security, Spring Data JPA, Hibernate |
| Data and documents | PostgreSQL, Flyway, Apache PDFBox, Apache POI, OpenPDF |
| Access control | Organisation-scoped access, role permissions, JWT sessions and optional TOTP authentication |
| Delivery and testing | Docker Compose, Nginx, GitHub Actions, JUnit, Vitest and Playwright |

### Repository structure

| Path | Contents |
| --- | --- |
| [frontend/](frontend/) | Public website, authentication, workspace and administration screens |
| [backend/](backend/) | Business modules, REST endpoints and backend tests |
| [Flyway migrations](backend/src/main/resources/db/migration/) | Versioned application schema changes |
| [database/](database/) | PostgreSQL initialisation and database notes |
| [deployment/docker/](deployment/docker/) | Container builds and Nginx configuration |
| [infrastructure/](infrastructure/) | Optional monitoring configuration |
| [scripts/](scripts/) | Startup, shutdown and backup utilities |
| [.github/workflows/](.github/workflows/) | Continuous integration workflows |
| [documentation/](documentation/) | Architecture, installation, operations and user guides |

## Development

For local development without Docker, install **JDK 21**, **Maven 3.9+**, **Node.js 20+** with npm and **PostgreSQL 15+**. Create a local database named `revcheck`. For a new native checkout copy `.env.example` to `.env`, then set database, JWT and administrator credentials. Keep Docker and native settings separate.

Set `APP_BASE_URL` and `CORS_ALLOWED_ORIGINS` to `http://localhost:5173` for Vite. The development server proxies `/api` requests to the backend on port `8080`.

On Windows, use the supplied PowerShell scripts from the repository root.

```powershell
.\scripts\start-revcheck.ps1
```

Open [the development workspace](http://localhost:5173) or [Swagger UI](http://localhost:8080/api/docs-ui.html). When finished, stop the local services.

```powershell
.\scripts\stop-revcheck.ps1
```

See the [installation guide](documentation/installation.md) for additional setup options.

## Testing

The test badge reflects the last local Vitest run. See the CI workflow for commit-specific results.

Run the backend tests from the repository root.

```powershell
Push-Location backend
mvn test
Pop-Location
```

Install the locked frontend dependencies, check types, run unit tests and build the client.

```powershell
Push-Location frontend
npm ci
npm run typecheck
npm test
npm run build
Pop-Location
```

Run browser tests against a running local stack with a disposable demo database. Keep `REVCHECK_WRITE_TESTS` unset unless you intend to create test records.

```powershell
Push-Location frontend
npx playwright install chromium
npm run test:e2e -- --workers=1
Pop-Location
```

The [CI workflow](.github/workflows/ci.yml) defines the automated checks. Review the results for the commit you plan to deploy.

## Operational boundaries

- **Quotation matching** — Confirm the linked quotation and its latest version against the customer's accepted terms before approving an order.
- **Customer decisions** — Staff record customer responses in RevCheck. Retain the supporting correspondence with the order.
- **Invoice reconciliation** — Results depend on the invoice lines available to RevCheck. Compare them with the issued invoice when using a separate accounting system.
- **Financial reporting** — Keep internal cost, approved selling price and collected revenue separate. Review totals by currency before combining results.
- **Integrations** — The generic REST importer supports mapped customer and product data. Validate any ERP-specific workflow separately.

## Security and deployment

> [!WARNING]
> Use fictional data in demo environments. Keep credentials, private keys, database backups and customer documents out of version control.

Before deploying a customer environment:

- Set `DEMO_SEED`, `DEMO_GENERATE_SAMPLES`, `DEV_ENDPOINTS_ENABLED` and `PAYMENTS_DEV_MODE` to `false`.
- Remove demo access and review any existing seeded accounts. Disabling future seeding does not remove existing records.
- Configure unique secrets, HTTPS, trusted origins and appropriate user permissions.
- Keep external document processing disabled until the customer authorises it.
- Back up PostgreSQL and uploaded documents together, then verify that both can be restored.

## Documentation

[User guide](documentation/user-guide.md) · [Architecture](documentation/architecture.md) · [Installation](documentation/installation.md) · [Security](documentation/security.md) · [Operations](documentation/operations.md) · [Changelog](CHANGELOG.md)

## License

RevCheck is proprietary software. All rights reserved. See [LICENSE](LICENSE) for the applicable terms.
