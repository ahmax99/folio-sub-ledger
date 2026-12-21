# Portfolio renames get their own insert-only table, kept with the firm

- Status: Accepted
- Proposed: 2026-12-21 by planner, from spec `docs/specs/2026-12-20-portfolio-rename-history.md` (#172)
- Accepted: 2026-12-21 by Ahmad Danish (owner, accepted in the #172 backlog-runner terminal session)
- Supersedes: none

## Context

A portfolio's name is the client's name. Today a rename overwrites it, and the only trace is a "Portfolio renamed" log line that expires after 30 days in prod. The owner decided on 2026-12-20 that the database must answer "what was this portfolio called then?" and, while the member is still in the firm, "who renamed it?". The owner approved spec decisions D2 and D4 on 2026-12-20; D5 (the log line becomes ids only) is part of the plan, not of this ADR.

This ADR covers **rename records only**. It sets no rule for approvals, postings, reversals or exports. Each of those needs its own Accepted ADR on attribution and retention before it is built.

Options for where the record lives: a typed rename table, or a general audit-event table with a JSON payload and a polymorphic subject reference.

## Decision

**D1: a typed table.** We will store each rename in `portfolio_renames`: `id`, `org_id`, `portfolio_id`, `member_id`, `old_name`, `new_name`, `renamed_at`, `seq`. Composite foreign keys `(org_id, portfolio_id)` and `(org_id, member_id)` let the database prove that the portfolio and the member belong to the record's firm. A general event table can enforce neither, and it mixes data with different retention and readers.

**D2: when the member leaves, only the member reference is cleared.** The member foreign key is `ON DELETE SET NULL (member_id)`, the same as `portfolios.created_by_member_id` and `invitations`. Leaving, removal and "Delete my account" all delete the `users` row, so one rule covers all three. We keep no copy of the member's name or email. Every record is inserted with a member, which a restrictive RLS insert policy enforces, so a null member always means "this member has left".

**D3: insert-only for the app.** The migration revokes every privilege `folio_app` gets from the default privileges, then grants back `SELECT, INSERT` only. `SELECT` is needed because Prisma's `create` runs `INSERT … RETURNING`. Clearing the member and deleting the firm still work because Postgres runs referential actions as the table owner, outside forced RLS and the revoked privileges. So that no write through another table can rewrite a record:

- The portfolio foreign key is `ON DELETE NO ACTION`, so a portfolio that has records cannot be deleted. Deleting the firm still cascades: the check runs after the firm's cascades have removed the records too.
- All three foreign keys are `ON UPDATE NO ACTION`, so changing a portfolio's, member's or firm's id cannot rewrite `portfolio_id`, `member_id` or `org_id`.
- `seq` is `GENERATED ALWAYS AS IDENTITY`, and `renamed_at` is filled in by the database, so the app sets neither.

**Order and time.** The rename takes the firm row lock `FOR KEY SHARE` and then the portfolio row lock `FOR NO KEY UPDATE`, before it reads the old name. A member removal locks the firm row `FOR UPDATE` first, so the two always take their locks in the same order and cannot deadlock. `renamed_at` is `TIMESTAMP(6) DEFAULT (clock_timestamp() AT TIME ZONE 'UTC')`:

- `clock_timestamp()` is read when the row is inserted, which is after the lock. `now()` would give the transaction's start time instead.
- The database clock is used, not each Lambda's clock.
- UTC without a time zone matches the other timestamp columns. `timestamptz` is avoided because Prisma's pg and Neon adapters drop the offset when they read one.

The order of records is `renamed_at, seq`. Because renames of one portfolio are serialized by the lock, `seq` increases along the real chain, even when two records share a timestamp or the clock steps back.

**D4: records live as long as the firm.** Deleting the firm deletes them (the firm foreign key cascades). The names are client data and follow the same rule as the portfolio's current name until R7 sets retention per firm. A wrong or erased name is removed by an operator, on the firm's written instruction. That procedure is a separate issue, due before real client data. The standard `organization_isolation` policy is kept, so an owner-level operator session that sets `app.org_id` can do it.

**Technical reason.** Typed columns with composite keys, forced RLS and a revoke make the database itself guarantee firm isolation, attribution at insert and immutability for the app, without trusting service code.

**Business reason.** An accountant or auditor can rely on the name history of a client's books. Deleting a member's row costs only the "who", which the owner accepted for renames: a rename changes no accounting figure.

## Consequences

- Easier: "what was it called at T" is one indexed query over `(org_id, portfolio_id, renamed_at, seq)`.
- Harder: no portfolio can be deleted once renamed. A future portfolio delete must decide what happens to its records, through a new ADR.
- Harder: "who renamed it" is lost once that member's row is deleted. A member can cause this with "Delete my account". The ids-only log line keeps their id for 30 days in prod.
- A later history feature (creation, attribute changes) adds its own table. It does not reuse this one.
- Renames now wait briefly while a membership change in the same firm holds the firm row lock.
- Must happen before real client data: the operator erasure procedure, and R7 retention covering this table.
- The identity sequence is shared by all firms, so gaps in `seq` show how many renames happened elsewhere. Only operators read `seq`.

## Compliance

- `organization.isolation.test.ts`: forced RLS on every table; for `portfolio_renames`, isolation between firms, no rows with `app.org_id` unset, a permission error for UPDATE, DELETE and TRUNCATE, `has_table_privilege` false for those three, an insert without a member refused, and a portfolio delete refused.
- `portfolio.schema.test.ts`: foreign keys from another firm rejected; the member delete clears only `member_id`; the firm delete cascades; every index except the primary key leads with `org_id`.
- `portfolio.rename.test.ts`: the record chain under concurrent renames, and deadlock-free ordering against a member removal.
- `correctness-reviewer` and `security-reviewer`: reject any `GRANT UPDATE`/`DELETE` on `portfolio_renames`, any `ON DELETE CASCADE` from `portfolios` or `users` to it, and any reuse of D2 for approvals, postings, reversals or exports without its own Accepted ADR.

## Alternatives

- **General audit-event table.** Rejected: the database can't enforce firm, portfolio or member on a polymorphic reference. It also has no second user yet.
- **Keep the bare member id when the row is deleted (no foreign key).** Rejected: once the row is gone the id leads to no person, and dropping the foreign key loses the proof that the member is in the same firm.
- **Copy the member's name or email into the record.** Rejected: it keeps personal data for a low-value fact.
- **`ON DELETE RESTRICT` on the portfolio key.** Behaved like `NO ACTION` on Postgres 17.5 in a probe, but `NO ACTION` is the documented form whose check may run after other cascades, which the firm delete relies on.
- **`@default(now())` or an app-supplied time.** Rejected: Prisma generates `now()` in the client, so the Lambda's clock, taken before the lock, would set the time.

## Sources

- `docs/specs/2026-12-20-portfolio-rename-history.md` (D1 to D5, owner approval 2026-12-20)
- `docs/decisions/2026-12-05-last-owner-guard-organization-row-lock.md` (the firm row lock that removals take)
- `docs/decisions/2026-12-18-portfolio-is-one-reporting-entity.md` (records reference the portfolio by id)
- `docs/decisions/2026-12-05-member-removal-deletes-row-then-identity.md`, `docs/decisions/2026-12-13-leaving-last-firm-deletes-login.md`
- PostgreSQL docs: referential actions, row-level locks, `clock_timestamp()`. A planner probe on PGlite (Postgres 17.5) confirmed the privileges, RLS, foreign keys and Prisma SQL. Lock contention was **not** verified there; the plan's tests must prove it.
