#!/usr/bin/env bash
set -euo pipefail

# Consistent MySQL backup + optional non-destructive restore drill for Linux VPS deployments.
DB_HOST="${DB_HOST:-127.0.0.1}"
DB_PORT="${DB_PORT:-3306}"
DB_NAME="${DB_NAME:-oes_prod}"
DB_USER="${DB_USER:-oes_app}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/oes}"
VERIFY_RESTORE="${VERIFY_RESTORE:-false}"

mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%d-%H%M%S)"
DUMP_FILE="${BACKUP_DIR}/${DB_NAME}-${STAMP}.sql.gz"
SHA_FILE="${DUMP_FILE}.sha256"

echo "[backup-mysql] Dumping ${DB_NAME} to ${DUMP_FILE}..."
mysqldump \
  --host="$DB_HOST" \
  --port="$DB_PORT" \
  --user="$DB_USER" \
  --single-transaction \
  --routines \
  --triggers \
  --events \
  --set-gtid-purged=OFF \
  --default-character-set=utf8mb4 \
  "$DB_NAME" | gzip -9 > "$DUMP_FILE"

sha256sum "$DUMP_FILE" > "$SHA_FILE"
echo "[backup-mysql] Checksum written to ${SHA_FILE}"

if [[ "$VERIFY_RESTORE" == "true" ]]; then
  VERIFY_DB="${DB_NAME}_restore_verify"
  echo "[backup-mysql] Restoring into temporary schema ${VERIFY_DB}..."
  mysql --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER" \
    -e "DROP DATABASE IF EXISTS \`${VERIFY_DB}\`; CREATE DATABASE \`${VERIFY_DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
  gzip -dc "$DUMP_FILE" | mysql --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER" "$VERIFY_DB"
  COUNTS="$(mysql --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER" -N -B "$VERIFY_DB" \
    -e "SELECT (SELECT COUNT(*) FROM users), (SELECT COUNT(*) FROM exams), (SELECT COUNT(*) FROM questions), (SELECT COUNT(*) FROM exam_attempts), (SELECT COUNT(*) FROM results);")"
  echo "[backup-mysql] Verified counts (users exams questions exam_attempts results): ${COUNTS}"
  mysql --host="$DB_HOST" --port="$DB_PORT" --user="$DB_USER" -e "DROP DATABASE IF EXISTS \`${VERIFY_DB}\`;"
  echo "[backup-mysql] Temporary schema dropped. Restore drill PASSED."
fi
