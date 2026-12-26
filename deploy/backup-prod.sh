#!/usr/bin/env bash
set -euo pipefail

BACKUP_ROOT="${BACKUP_ROOT:-/mnt/d/yb04-backups}"
DB_DIR="$BACKUP_ROOT/db"
UPLOADS_DIR="$BACKUP_ROOT/uploads-mirror"
LOG_FILE="$BACKUP_ROOT/backup.log"

PG_CONTAINER="${PG_CONTAINER:-yb04-postgres-prod}"
PG_USER="${PG_USER:-postgres}"
PG_DB="${PG_DB:-yb04_project_db}"
UPLOADS_VOLUME="${UPLOADS_VOLUME:-prod_yb04_uploads}"
RETENTION_DAYS="${RETENTION_DAYS:-20}"

mkdir -p "$DB_DIR" "$UPLOADS_DIR"

STAMP="$(date +%Y-%m-%d_%H%M)"
TMP_SQL_GZ="$DB_DIR/.yb04_db_${STAMP}.sql.gz.tmp"
OUT_SQL_GZ="$DB_DIR/yb04_db_${STAMP}.sql.gz"

log_line() {
  printf '[%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$1" >> "$LOG_FILE"
}

# 1. Backup & nen PostgreSQL Prod
if ! docker ps --format '{{.Names}}' | grep -qx "$PG_CONTAINER"; then
  log_line "ERROR: Container $PG_CONTAINER khong chay"
  exit 1
fi

docker exec "$PG_CONTAINER" pg_dump -U "$PG_USER" --clean --if-exists "$PG_DB" | gzip -9 > "$TMP_SQL_GZ"
if [ ! -s "$TMP_SQL_GZ" ]; then
  rm -f "$TMP_SQL_GZ"
  log_line "ERROR: File dump rong"
  exit 1
fi
mv "$TMP_SQL_GZ" "$OUT_SQL_GZ"

# 2. Dong bo file dinh kem tang dan (chi copy file moi/sua, KHONG xoa file cu)
if docker volume inspect "$UPLOADS_VOLUME" >/dev/null 2>&1; then
  docker run --rm \
    -v "${UPLOADS_VOLUME}:/src:ro" \
    -v "${UPLOADS_DIR}:/dst" \
    alpine:3.20 sh -c 'cp -au /src/. /dst/ 2>/dev/null || true'
fi

# 3. Tu dong xoa ban DB cu hon RETENTION_DAYS (mac dinh 20 ngay)
find "$DB_DIR" -maxdepth 1 -name "yb04_db_*.sql.gz" -type f -mtime +"$RETENTION_DAYS" -delete

# Giu file backup.log gon nhe (cat giu 200 dong cuoi neu vuot 500 dong)
if [ -f "$LOG_FILE" ] && [ "$(wc -l < "$LOG_FILE")" -gt 500 ]; then
  tail -n 200 "$LOG_FILE" > "${LOG_FILE}.tmp" && mv "${LOG_FILE}.tmp" "$LOG_FILE"
fi

DB_SIZE="$(du -h "$OUT_SQL_GZ" | cut -f1)"
log_line "OK: $OUT_SQL_GZ ($DB_SIZE) + uploads-mirror"
echo "Backup OK: $OUT_SQL_GZ ($DB_SIZE)"
