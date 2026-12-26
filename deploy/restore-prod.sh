#!/usr/bin/env bash
set -euo pipefail

# Su dung:
#   ./restore-prod.sh <duong_dan_file.sql.gz> [temp|full]
# Mac dinh [temp]: nap vao DB tam yb04_restore_temp de xem/cuu du lieu ma KHONG ghi de DB Prod.

BACKUP_FILE="${1:-}"
MODE="${2:-temp}"
PG_CONTAINER="${PG_CONTAINER:-yb04-postgres-prod}"
PG_USER="${PG_USER:-postgres}"
PROD_DB="${PROD_DB:-yb04_project_db}"
TEMP_DB="${TEMP_DB:-yb04_restore_temp}"

if [ -z "$BACKUP_FILE" ] || [ ! -f "$BACKUP_FILE" ]; then
  echo "Cach dung: $0 /mnt/d/yb04-backups/db/yb04_db_YYYY-MM-DD_HHmm.sql.gz [temp|full]"
  echo "Danh sach ban backup hien co:"
  ls -lh /mnt/d/yb04-backups/db/yb04_db_*.sql.gz 2>/dev/null || echo "  (Chua co ban backup nao)"
  exit 1
fi

if [ "$MODE" = "temp" ]; then
  echo "Dang tao & nap vao DB tam '$TEMP_DB' (khong anh huong DB Prod '$PROD_DB')..."
  docker exec "$PG_CONTAINER" psql -U "$PG_USER" -d postgres -c "DROP DATABASE IF EXISTS \"$TEMP_DB\";"
  docker exec "$PG_CONTAINER" psql -U "$PG_USER" -d postgres -c "CREATE DATABASE \"$TEMP_DB\";"
  gzip -dc "$BACKUP_FILE" | docker exec -i "$PG_CONTAINER" psql -U "$PG_USER" -d "$TEMP_DB" >/dev/null
  echo "Xong! Ket noi DB tam tai 127.0.0.1:5433 -> Database: $TEMP_DB"
  echo "Khi xong viec, xoa DB tam bang: docker exec $PG_CONTAINER psql -U $PG_USER -d postgres -c 'DROP DATABASE IF EXISTS \"$TEMP_DB\";'"
elif [ "$MODE" = "full" ]; then
  read -r -p "CANH BAO: Ghi de TOAN BO DB Prod '$PROD_DB'? Nhap 'YES' de xac nhan: " CONFIRM
  if [ "$CONFIRM" != "YES" ]; then
    echo "Da huy."
    exit 1
  fi
  docker stop yb04-backend-prod >/dev/null 2>&1 || true
  gzip -dc "$BACKUP_FILE" | docker exec -i "$PG_CONTAINER" psql -U "$PG_USER" -d "$PROD_DB" >/dev/null
  docker start yb04-backend-prod >/dev/null
  echo "Da khoi phuc toan bo DB Prod '$PROD_DB' va bat lai yb04-backend-prod."
else
  echo "Mode khong hop le: $MODE (chi nhan 'temp' hoac 'full')"
  exit 1
fi
