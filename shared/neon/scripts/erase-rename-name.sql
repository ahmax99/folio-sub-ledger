-- Erase a client name from one portfolio's rename history, on the firm's written instruction.
-- Procedure, record keeping and residual copies: docs/runbook.md, "Erase a client name from rename history".
-- Decision: docs/decisions/2026-12-21-portfolio-rename-records.md (D3: insert-only for the app; D4: operator erasure).
--
-- Run it as the table owner in an interactive psql session, then COMMIT or ROLLBACK by hand:
--   psql "$OWNER_URL" -v org_id=<firm uuid> -v record_id=<rename record uuid> -v side=old|new
--   \i shared/neon/scripts/erase-rename-name.sql
-- side=new erases the record's new_name, side=old its old_name. Never type the name itself:
-- the script reads it from the record, so it stays out of shell history, psql history and the record of this run.

\set ON_ERROR_STOP on

SELECT :'side' IN ('old', 'new') AS side_ok \gset
\if :side_ok
\else
  \echo 'side must be old or new. Nothing changed.'
  \quit
\endif

BEGIN;

-- Transaction-local, like the app's db.run: forced RLS then matches only this firm's rows.
SELECT set_config('app.org_id', :'org_id', true) <> '' AS org_set,
       r.rolsuper OR r.rolbypassrls AS bypasses_rls
FROM pg_roles r
WHERE r.rolname = current_user \gset

\if :org_set
\else
  ROLLBACK;
  \echo 'app.org_id is not set. Nothing changed.'
  \quit
\endif

\if :bypasses_rls
  \echo 'WARNING: this role bypasses RLS. Only the org_id filters below limit the change to one firm.'
\endif

-- The name never leaves SQL: it is compared, never selected. Comparisons ignore case, so every spelling goes.
CREATE TEMP TABLE erase_target ON COMMIT DROP AS
SELECT r.portfolio_id,
       CASE :'side' WHEN 'old' THEN r.old_name ELSE r.new_name END AS name
FROM portfolio_renames r
WHERE r.org_id = :'org_id'::uuid
  AND r.id = :'record_id'::uuid;

SELECT count(*) = 1 AS found,
       coalesce(bool_or(t.name = '[erased]'), false) AS already_erased,
       coalesce(bool_or(lower(p.name) = lower(t.name)), false) AS is_current_name
FROM erase_target t
LEFT JOIN portfolios p ON p.org_id = :'org_id'::uuid AND p.id = t.portfolio_id \gset

\if :found
\else
  ROLLBACK;
  \echo 'No rename record with that id in that firm. Nothing changed.'
  \quit
\endif

\if :already_erased
  ROLLBACK;
  \echo 'That name is already erased. Nothing changed.'
  \quit
\endif

\if :is_current_name
  ROLLBACK;
  \echo 'The portfolio still has this name. Have the firm rename it first, then run this again: the new rename record holds the name too.'
  \quit
\endif

\echo 'Preview: the records that hold the name. Check that the record the firm confirmed is listed with its renamed_at and seq before you COMMIT.'
SELECT r.id, r.renamed_at, r.seq, lower(r.old_name) = lower(t.name) AS in_old_name, lower(r.new_name) = lower(t.name) AS in_new_name
FROM portfolio_renames r
JOIN erase_target t ON r.portfolio_id = t.portfolio_id
WHERE r.org_id = :'org_id'::uuid
  AND (lower(r.old_name) = lower(t.name) OR lower(r.new_name) = lower(t.name))
ORDER BY r.renamed_at, r.seq;

-- Only the two name columns change; id, portfolio, member, time and seq stay.
UPDATE portfolio_renames r
SET old_name = CASE WHEN lower(r.old_name) = lower(t.name) THEN '[erased]' ELSE r.old_name END,
    new_name = CASE WHEN lower(r.new_name) = lower(t.name) THEN '[erased]' ELSE r.new_name END
FROM erase_target t
WHERE r.org_id = :'org_id'::uuid
  AND r.portfolio_id = t.portfolio_id
  AND (lower(r.old_name) = lower(t.name) OR lower(r.new_name) = lower(t.name))
RETURNING r.id, r.seq;

\echo 'Compare the ids above with the preview. If they match, type COMMIT; otherwise ROLLBACK;'
