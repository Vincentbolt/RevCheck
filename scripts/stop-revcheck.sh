#!/usr/bin/env bash
# Stops the processes started by start-revcheck.sh
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
for f in "$ROOT/.revcheck-backend.pid" "$ROOT/.revcheck-web.pid"; do
  if [ -f "$f" ]; then kill "$(cat "$f")" 2>/dev/null || true; rm -f "$f"; fi
done
pkill -f "revcheck-backend.jar" 2>/dev/null || true
echo "[RevCheck] Stopped."
