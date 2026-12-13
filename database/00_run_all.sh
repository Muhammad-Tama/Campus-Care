#!/usr/bin/env bash
# Membangun ulang database CampusCare dari nol lalu menjalankan pengujian integritas.
# Pemakaian: DB_NAME=campuscare PSQL_CMD="psql -U postgres -h localhost" ./00_run_all.sh
set -euo pipefail
DB_NAME="${DB_NAME:-campuscare}"
PSQL_CMD="${PSQL_CMD:-psql -U postgres -h localhost}"
DIR="$(cd "$(dirname "$0")" && pwd)"

$PSQL_CMD -d postgres -v ON_ERROR_STOP=1 -q -c "DROP DATABASE IF EXISTS $DB_NAME;" -c "CREATE DATABASE $DB_NAME;"
$PSQL_CMD -d "$DB_NAME" -v ON_ERROR_STOP=1 -q -f "$DIR/01_schema.sql"
$PSQL_CMD -d "$DB_NAME" -v ON_ERROR_STOP=1 -q -f "$DIR/02_seed_testing_accounts.sql"
echo "Skema dan seed berhasil."
$PSQL_CMD -d "$DB_NAME" -f "$DIR/03_integrity_tests.sql" 2>&1 | grep NOTICE | sed 's/^.*NOTICE:  //' | tee "$DIR/hasil_pengujian.txt"
echo "PASS: $(grep -c '^PASS' "$DIR/hasil_pengujian.txt")  FAIL: $(grep -c '^FAIL' "$DIR/hasil_pengujian.txt")"
