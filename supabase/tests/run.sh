#!/usr/bin/env bash
# Test de migratie en RLS tegen een tijdelijke lokale PostgreSQL-database.
# Vereist: psql en een draaiende PostgreSQL (PGHOST/PGUSER/PGPORT naar wens).
set -euo pipefail
cd "$(dirname "$0")"
DB="declaratie_test_$$"
createdb "$DB"
trap 'dropdb --if-exists "$DB"' EXIT
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase_stub.sql
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f ../migrations/20261130000000_init.sql
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f ../migrations/20261201000000_office_address.sql
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f workflow_test.sql
