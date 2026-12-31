# Installation

## Windows 11 (recommended folder D:\RevCheck)
1. Install JDK 21 (Temurin), Maven 3.9, Node.js 20 LTS, PostgreSQL 17 (remember the `postgres` password).
2. Extract `RevCheck-v1.0.0.zip` to `D:\RevCheck`, open **Command Prompt**:
   ```bat
   cd /d D:\RevCheck
   copy .env.example .env
   notepad .env            (set DB_PASSWORD, JWT_SECRET, PLATFORM_ADMIN_PASSWORD)
   createdb -U postgres revcheck
   scripts\start-revcheck.bat
   ```
   Stop with `scripts\stop-revcheck.bat`. PowerShell: `.\scripts\start-revcheck.ps1` / `.\scripts\stop-revcheck.ps1`.
3. Open http://localhost:5173 and sign in with the demo owner account (README).

## Linux / macOS
```bash
cp .env.example .env && createdb revcheck
./scripts/start-revcheck.sh        # add --skip-build after the first run
./scripts/stop-revcheck.sh
```

## Docker
`cp .env.example .env` → set the three required values → `docker compose up -d --build` → http://localhost:8088.
Optional object storage: `docker compose --profile storage up -d`.

## Environment variables
See `.env.example` (every variable is documented inline). Production: set `DEV_ENDPOINTS_ENABLED=false`,
`DEMO_SEED=false`, `DEMO_GENERATE_SAMPLES=false`, `EMAIL_MODE=smtp`, a 64+ character `JWT_SECRET`, and `AI_PROVIDER` only
if you accept sending documents to that provider (`AI_ALLOW_CUSTOMER_DATA`).

> These procedures were exercised on Linux only. The Windows and macOS scripts and the Docker build were not run.
