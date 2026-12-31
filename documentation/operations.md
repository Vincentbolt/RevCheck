# Operations

- **Backup**: `scripts/backup.sh /backups` (pg_dump custom format + document archive). Restore instructions in `database/README.md`.
- **Monitoring**: `docker compose -f docker-compose.yml -f infrastructure/monitoring/docker-compose.monitoring.yml up -d`
  with `MONITORING_EXPOSE_PROMETHEUS=true`; Grafana http://localhost:3000, Prometheus http://localhost:9090.
- **Health**: `GET /actuator/health` → `{"status":"UP"}`. Logs go to stdout; email in `log` mode is written there too.
- **Jobs**: extraction sweeper (60 s), webhook retries (30 s), approval escalation (15 min), quotation expiry (00:30),
  billing (03:00), scheduled reports (06:00).
- **Troubleshooting**: `DATA_INTEGRITY` on login → check the `sessions` table has `refresh_token_hash` NOT NULL and run the
  latest migration; `invalid byte sequence` on extraction → control characters are now stripped, reprocess the document;
  port 8080 busy → `SERVER_PORT=8090`; CORS errors → add the frontend origin to `CORS_ALLOWED_ORIGINS`.
