#!/usr/bin/env bash
# Pause writes first. Local mode uses exported environment variables or .pgpass.
# For the bundled Compose stack use scripts/backup.sh --compose /path/to/backups
set -euo pipefail
umask 077
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
mode=local
if [[ ${1:-} == --compose ]]; then mode=compose; shift; fi
dest="${1:-$root/backups}"
mkdir -p "$dest"
dest="$(cd "$dest" && pwd -P)"
cd "$root"
if [[ $mode == compose ]]; then
  storage=$(docker compose exec -T backend printenv STORAGE_TYPE)
else
  storage=${STORAGE_TYPE:-local}
fi
if [[ $storage != local ]]; then
  echo "Remote storage detected. Snapshot the bucket and database separately." >&2
  exit 1
fi
temp=$(mktemp -d "$dest/.revcheck.XXXXXXXX")
trap 'rm -rf -- "$temp"' EXIT
if [[ $mode == compose ]]; then
  docker compose exec -T db sh -ec 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > "$temp/database.dump"
  docker compose exec -T backend tar -czf - -C /app/data documents > "$temp/documents.tgz"
else
  docs=${STORAGE_LOCAL_DIR:-backend/data/documents}
  [[ -d $docs ]] || { echo "Set STORAGE_LOCAL_DIR to the existing document directory." >&2; exit 1; }
  docs=$(cd "$docs" && pwd -P)
  [[ "$dest/" != "$docs/"* ]] || { echo "Choose a backup location outside document storage." >&2; exit 1; }
  url=${DB_URL:-jdbc:postgresql://localhost:5432/revcheck}
  if [[ -n ${DB_PASSWORD:-} ]]; then export PGPASSWORD="$DB_PASSWORD"; fi
  pg_dump -U "${DB_USERNAME:-postgres}" -Fc --dbname="${url#jdbc:}" > "$temp/database.dump"
  tar -czf "$temp/documents.tgz" -C "$(dirname "$docs")" "$(basename "$docs")"
fi
[[ $(head -c 5 "$temp/database.dump") == PGDMP ]]
tar -tzf "$temp/documents.tgz" >/dev/null
(cd "$temp" && sha256sum database.dump documents.tgz > SHA256SUMS)
out="$dest/revcheck-$(date +%Y%m%d-%H%M%S)-${temp##*.}"
mv "$temp" "$out"
trap - EXIT
echo "Backup written to $out"
