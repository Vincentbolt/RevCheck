#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  RevCheck for Linux / macOS: builds (optional) and starts backend + web app.
#  Usage: ./scripts/start-revcheck.sh [--skip-build] [--no-demo]
#  Requirements: JDK 21, Maven 3.9+, Node.js 20+, PostgreSQL 15+ running locally
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
SKIP_BUILD=0; EXTRA_ARGS=()
for a in "$@"; do case "$a" in --skip-build) SKIP_BUILD=1;; *) EXTRA_ARGS+=("$a");; esac; done

if [ ! -f .env ]; then echo "[RevCheck] .env not found. Copy .env.example to .env and set the values first."; exit 1; fi
set -a; . ./.env; set +a

command -v java >/dev/null || { echo "[RevCheck] JDK 21 not found on PATH"; exit 1; }

if [ "$SKIP_BUILD" -eq 0 ]; then
  echo "[RevCheck] Building backend (tests skipped)..."
  (cd backend && mvn -B -q -DskipTests package)
  echo "[RevCheck] Installing web dependencies (first run only)..."
  (cd frontend && [ -d node_modules ] || npm install)
fi

echo "[RevCheck] Starting backend on http://localhost:${SERVER_PORT:-8080} ..."
(cd backend && nohup java -jar target/revcheck-backend.jar "${EXTRA_ARGS[@]}" > "$ROOT/backend/backend.log" 2>&1 & echo $! > "$ROOT/.revcheck-backend.pid")
echo "[RevCheck] Starting web app on http://localhost:5173 ..."
(cd frontend && nohup npm run dev > "$ROOT/frontend/web.log" 2>&1 & echo $! > "$ROOT/.revcheck-web.pid")

echo ""
echo "  Web app:   http://localhost:5173"
echo "  API docs:  http://localhost:${SERVER_PORT:-8080}/api/docs-ui.html"
echo "  Stop with: ./scripts/stop-revcheck.sh"
