#!/usr/bin/env bash
# Tests erase-rename-name.sql on a local Postgres with synthetic data (#178). Never point it at dev or prod.
#
# It creates a throwaway database and a table-owner role that is neither superuser nor BYPASSRLS, as on Neon,
# applies the Prisma migrations as that owner, seeds two firms and checks the erasure under forced RLS.
#
#   docker run -d --name folio-pg-issue-178 -e POSTGRES_PASSWORD=postgres -p 127.0.0.1:55178:5432 postgres:19
#   bash shared/neon/scripts/test-erase-rename-name.sh
#
# psql runs from PATH, or inside ERASE_TEST_CONTAINER (default folio-pg-issue-178) when psql is not installed.
set -euo pipefail

PG_HOST="${ERASE_TEST_HOST:-127.0.0.1}"
PG_PORT="${ERASE_TEST_PORT:-55178}"
ADMIN_USER="${ERASE_TEST_ADMIN_USER:-postgres}"
ADMIN_PASSWORD="${ERASE_TEST_ADMIN_PASSWORD:-postgres}"
CONTAINER="${ERASE_TEST_CONTAINER:-folio-pg-issue-178}"

case "$PG_HOST" in
  127.0.0.1 | localhost) ;;
  *)
    echo "Refusing to run against $PG_HOST: this test only runs on a local Postgres." >&2
    exit 1
    ;;
esac

DB=folio_erase_test
OWNER=folio_erase_owner
OWNER_PASSWORD=erase-test-only
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
NEON_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
ERASE_SQL="$SCRIPT_DIR/erase-rename-name.sql"

# psql as a given user and database; extra arguments pass through. SQL comes on stdin.
run_psql() {
  local user="$1" password="$2" db="$3"
  shift 3
  if command -v psql >/dev/null 2>&1; then
    PGPASSWORD="$password" psql -X -q -h "$PG_HOST" -p "$PG_PORT" -U "$user" -d "$db" "$@"
  else
    docker exec -i -e PGPASSWORD="$password" "$CONTAINER" \
      psql -X -q -h 127.0.0.1 -p 5432 -U "$user" -d "$db" "$@"
  fi
}
admin() { run_psql "$ADMIN_USER" "$ADMIN_PASSWORD" "$@"; }
owner() { run_psql "$OWNER" "$OWNER_PASSWORD" "$DB" "$@"; }
# One value from a query, as the owner with app.org_id set to $1.
owner_value() {
  owner -tA -v ON_ERROR_STOP=1 <<SQL
BEGIN;
SET LOCAL app.org_id TO '$1';
$2
COMMIT;
SQL
}

failures=0
check() {
  if [ "$2" = "$3" ]; then
    echo "PASS $1"
  else
    echo "FAIL $1: expected [$3], got [$2]"
    failures=$((failures + 1))
  fi
}

cleanup() {
  admin postgres -v ON_ERROR_STOP=0 >/dev/null 2>&1 <<SQL || true
DROP DATABASE IF EXISTS $DB WITH (FORCE);
-- Memberships the owner granted (to the runtime roles) block DROP ROLE; revoke only those.
DO \$\$
DECLARE m record;
BEGIN
  FOR m IN
    SELECT r.rolname AS role, u.rolname AS member
    FROM pg_auth_members a
    JOIN pg_roles r ON r.oid = a.roleid
    JOIN pg_roles u ON u.oid = a.member
    WHERE a.grantor = (SELECT oid FROM pg_roles WHERE rolname = '$OWNER')
  LOOP
    EXECUTE format('REVOKE %I FROM %I GRANTED BY %I', m.role, m.member, '$OWNER');
  END LOOP;
END
\$\$;
DROP ROLE IF EXISTS $OWNER;
SQL
}
trap cleanup EXIT

cleanup
admin postgres -v ON_ERROR_STOP=1 >/dev/null <<SQL
CREATE ROLE $OWNER LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE PASSWORD '$OWNER_PASSWORD';
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'folio_app') THEN
    CREATE ROLE folio_app NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'folio_invitee') THEN
    CREATE ROLE folio_invitee NOLOGIN NOSUPERUSER NOBYPASSRLS;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'folio_runtime_a') THEN
    CREATE ROLE folio_runtime_a LOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT PASSWORD NULL;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'folio_runtime_b') THEN
    CREATE ROLE folio_runtime_b LOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT PASSWORD NULL;
  END IF;
END
\$\$;
-- The migrations grant these to the runtime roles, which needs ADMIN OPTION.
GRANT folio_app, folio_invitee TO $OWNER WITH ADMIN OPTION;
CREATE DATABASE $DB OWNER $OWNER;
SQL

(cd "$NEON_DIR" && DATABASE_URL="postgresql://$OWNER:$OWNER_PASSWORD@$PG_HOST:$PG_PORT/$DB" \
  bun --bun prisma migrate deploy >/dev/null)

# Fixed ids, so assertions can name records. Synthetic names only.
ORG_A=00000000-0000-7000-8000-00000000000a
ORG_B=00000000-0000-7000-8000-00000000000b
MEMBER_A=00000000-0000-7000-8000-0000000000a1
MEMBER_B=00000000-0000-7000-8000-0000000000b1
P1=00000000-0000-7000-8000-0000000000a2
P2=00000000-0000-7000-8000-0000000000a3
PB=00000000-0000-7000-8000-0000000000b2
R1=00000000-0000-7000-8000-0000000001a1 # P1: Alpha -> Bravo
R2=00000000-0000-7000-8000-0000000001a2 # P1: Bravo -> Charlie (current name)
R3=00000000-0000-7000-8000-0000000001a3 # P2: Bravo -> Delta
R4=00000000-0000-7000-8000-0000000001b1 # firm B: Bravo -> Echo
R5=00000000-0000-7000-8000-0000000001a4 # P2: Delta -> Foxtrot (current name)
P3=00000000-0000-7000-8000-0000000000a4
R6=00000000-0000-7000-8000-0000000001a5 # P3: Hotel -> HOTEL (a case-only rename)
R7=00000000-0000-7000-8000-0000000001a6 # P3: HOTEL -> India (current name)

seed_firm() { # org member portfolios_sql renames_sql
  owner -v ON_ERROR_STOP=1 >/dev/null <<SQL
BEGIN;
SELECT set_config('app.org_id', '$1', true);
INSERT INTO organizations (id, name, updated_at) VALUES ('$1', 'Firm $1', now());
INSERT INTO users (id, org_id, role, cognito_sub, email, name, updated_at)
  VALUES ('$2', '$1', 'OWNER', 'sub-$2', 'owner@example.test', 'Synthetic Owner', now());
$3
$4
COMMIT;
SQL
}

seed_firm "$ORG_A" "$MEMBER_A" "
INSERT INTO portfolios (id, org_id, name, updated_at) VALUES
  ('$P1', '$ORG_A', 'Charlie', now()), ('$P2', '$ORG_A', 'Foxtrot', now()), ('$P3', '$ORG_A', 'India', now());" "
INSERT INTO portfolio_renames (id, org_id, portfolio_id, member_id, old_name, new_name) VALUES
  ('$R1', '$ORG_A', '$P1', '$MEMBER_A', 'Alpha', 'Bravo'),
  ('$R2', '$ORG_A', '$P1', '$MEMBER_A', 'Bravo', 'Charlie'),
  ('$R3', '$ORG_A', '$P2', '$MEMBER_A', 'Bravo', 'Delta'),
  ('$R5', '$ORG_A', '$P2', '$MEMBER_A', 'Delta', 'Foxtrot'),
  ('$R6', '$ORG_A', '$P3', '$MEMBER_A', 'Hotel', 'HOTEL'),
  ('$R7', '$ORG_A', '$P3', '$MEMBER_A', 'HOTEL', 'India');"
seed_firm "$ORG_B" "$MEMBER_B" "
INSERT INTO portfolios (id, org_id, name, updated_at) VALUES ('$PB', '$ORG_B', 'Echo', now());" "
INSERT INTO portfolio_renames (id, org_id, portfolio_id, member_id, old_name, new_name) VALUES
  ('$R4', '$ORG_B', '$PB', '$MEMBER_B', 'Bravo', 'Echo');"

ROW_SQL="SELECT string_agg(concat_ws('|', id, portfolio_id, member_id, old_name, new_name, renamed_at, seq), ';' ORDER BY seq) FROM portfolio_renames"
KEYS_SQL="SELECT string_agg(concat_ws('|', id, portfolio_id, member_id, renamed_at, seq), ';' ORDER BY seq) FROM portfolio_renames"
p1_keys_before=$(owner_value "$ORG_A" "$KEYS_SQL WHERE portfolio_id = '$P1';")
p2_before=$(owner_value "$ORG_A" "$ROW_SQL WHERE portfolio_id = '$P2';")
firm_b_before=$(owner_value "$ORG_B" "$ROW_SQL;")

# Runs the erasure non-interactively, then COMMIT in the same session (as the operator would type it).
erase() { # user password org record side
  run_psql "$1" "$2" "$DB" -v org_id="$3" -v record_id="$4" -v side="$5" -f - -c 'COMMIT;' 2>&1 <"$ERASE_SQL"
}

# 1. The owner role cannot bypass RLS, so the rest runs under forced RLS.
check "owner is neither superuser nor BYPASSRLS" \
  "$(admin postgres -tA -c "SELECT rolsuper OR rolbypassrls FROM pg_roles WHERE rolname = '$OWNER'")" "f"

# 2. Erase "Bravo" through R1's new_name: R1 and its neighbour R2 change, nothing else.
out=$(erase "$OWNER" "$OWNER_PASSWORD" "$ORG_A" "$R1" new)
check "erasure reports two changed records" "$(grep -c "$R1\|$R2" <<<"$out")" "4" # preview + RETURNING
check "R1 new_name erased" "$(owner_value "$ORG_A" "SELECT old_name || '>' || new_name FROM portfolio_renames WHERE id = '$R1';")" "Alpha>[erased]"
check "R2 old_name erased" "$(owner_value "$ORG_A" "SELECT old_name || '>' || new_name FROM portfolio_renames WHERE id = '$R2';")" "[erased]>Charlie"
check "id, portfolio, member, time and seq kept" "$(owner_value "$ORG_A" "$KEYS_SQL WHERE portfolio_id = '$P1';")" "$p1_keys_before"
check "other portfolio of the firm unchanged" "$(owner_value "$ORG_A" "$ROW_SQL WHERE portfolio_id = '$P2';")" "$p2_before"
check "other firm unchanged" "$(owner_value "$ORG_B" "$ROW_SQL;")" "$firm_b_before"
check "the name is not in the output" "$(grep -c 'Bravo' <<<"$out" || true)" "0"

# 3. Another firm's org_id with firm A's record finds nothing.
out=$(erase "$OWNER" "$OWNER_PASSWORD" "$ORG_B" "$R3" old)
check "wrong firm: nothing found" "$(grep -c 'No rename record' <<<"$out")" "1"
check "wrong firm: R3 unchanged" "$(owner_value "$ORG_A" "$ROW_SQL WHERE portfolio_id = '$P2';")" "$p2_before"

# 4. Without app.org_id, forced RLS hides every row from the owner.
check "owner without app.org_id updates 0 rows" \
  "$(owner -tA -c "UPDATE portfolio_renames SET new_name = 'x' RETURNING id" | grep -c . || true)" "0"
out=$(erase "$OWNER" "$OWNER_PASSWORD" "" "$R3" old || true)
check "script without org_id stops" "$(grep -c 'app.org_id is not set' <<<"$out")" "1"

# 5. The current name is refused until the firm renames the portfolio.
out=$(erase "$OWNER" "$OWNER_PASSWORD" "$ORG_A" "$R2" new)
check "current name refused" "$(grep -c 'still has this name' <<<"$out")" "1"
check "current name: P1 unchanged" "$(owner_value "$ORG_A" "SELECT new_name FROM portfolio_renames WHERE id = '$R2';")" "Charlie"

# 6. An already erased name and a bad side change nothing.
out=$(erase "$OWNER" "$OWNER_PASSWORD" "$ORG_A" "$R1" new)
check "already erased refused" "$(grep -c 'already erased' <<<"$out")" "1"
out=$(erase "$OWNER" "$OWNER_PASSWORD" "$ORG_A" "$R1" both || true)
check "bad side refused" "$(grep -c 'side must be old or new' <<<"$out")" "1"

# 7. The app role still cannot change or delete records.
for statement in "UPDATE portfolio_renames SET new_name = 'x'" "DELETE FROM portfolio_renames"; do
  out=$(owner -v ON_ERROR_STOP=1 2>&1 <<SQL || true
BEGIN;
SET LOCAL ROLE folio_app;
SELECT set_config('app.org_id', '$ORG_A', true);
$statement;
SQL
  )
  check "folio_app refused: ${statement%% *}" "$(grep -c 'permission denied' <<<"$out")" "1"
done

# 8. Every spelling of the name goes, whatever its case.
erase "$OWNER" "$OWNER_PASSWORD" "$ORG_A" "$R6" old >/dev/null
check "case variants erased" \
  "$(owner_value "$ORG_A" "SELECT string_agg(old_name || '>' || new_name, ',' ORDER BY seq) FROM portfolio_renames WHERE portfolio_id = '$P3';")" \
  "[erased]>[erased],[erased]>India"

# 9. A role that bypasses RLS (the superuser here) is still limited to one firm by the org_id filters.
firm_b_before=$(owner_value "$ORG_B" "$ROW_SQL;")
out=$(erase "$ADMIN_USER" "$ADMIN_PASSWORD" "$ORG_A" "$R3" new) # erases "Delta" in P2
check "bypassing role is warned" "$(grep -c 'bypasses RLS' <<<"$out")" "1"
check "bypassing role: R3 and R5 erased" \
  "$(owner_value "$ORG_A" "SELECT string_agg(old_name || '>' || new_name, ',' ORDER BY seq) FROM portfolio_renames WHERE portfolio_id = '$P2';")" \
  "Bravo>[erased],[erased]>Foxtrot"
check "bypassing role: other firm unchanged" "$(owner_value "$ORG_B" "$ROW_SQL;")" "$firm_b_before"

if [ "$failures" -gt 0 ]; then
  echo "$failures check(s) failed"
  exit 1
fi
echo "All checks passed"
