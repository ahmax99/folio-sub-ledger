# Last-Owner guard serializes on the organization row

- Status: Accepted
- Proposed: 2026-12-05 by planner
- Accepted: 2026-12-05 by owner
- Supersedes: none

## Context

Issue #71 makes "a firm that still has members always has an Owner" an API rule (`docs/specs/2026-12-05-owner-changes-member-role-or-removes.md`). Demoting or removing an Owner must check that another Owner remains, and the check must hold when two Owners act on each other at the same moment. Under Postgres's default READ COMMITTED, two transactions that each count "2 Owners" and each demote the other both commit and leave zero Owners.

Options:

1. **Lock the organization row** (`SELECT 1 FROM organizations WHERE id = $orgId FOR UPDATE`) at the start of the transaction, then re-read the target and count Owners.
2. **Lock the Owner rows** (`SELECT … FROM users WHERE org_id = $orgId AND role = 'OWNER' FOR UPDATE`).
3. **SERIALIZABLE isolation** for these transactions, with retry on serialization failure.
4. **Transaction-scoped advisory lock** keyed on the org id.
5. **A database trigger or constraint** that rejects a write leaving zero Owners.

## Decision

We will serialize every membership write that can reduce a firm's Owner count (role change, member removal, "Delete my account") on the organization row. Inside one `db.run` transaction the service:

1. locks the organization row with `SELECT 1 FROM organizations WHERE id = $orgId FOR UPDATE`,
2. re-reads the target member (it may have changed or gone since the authorization read),
3. counts the firm's Owners and members,
4. refuses (no write) or writes, then commits, releasing the lock.

The refusal is returned from the transaction as a value and turned into `AppError('BAD_REQUEST', …)` outside it, so expected refusals are not reported to Sentry.

**Technical justification.** One lock per firm is easy to reason about: every guarded write in a firm runs one at a time, so the count each one sees is the committed truth. `folio_app` already has `UPDATE` on `organizations` and RLS confines the lock to the caller's own firm, so no migration or grant is needed. It works through the existing `OrganizationDb.run` without changing its isolation level.

**Business justification.** A firm with no Owner has nobody who can administer it, which is a support ticket and a manual database fix. Role changes are rare, so serializing them per firm costs nothing a user can notice.

## Consequences

- Concurrent role changes and removals in the same firm wait for each other (milliseconds). Different firms never contend.
- A concurrent firm rename (`update Organization`) waits briefly behind a guarded write, and the other way round.
- Every future write that can lower the Owner count (for example invitation acceptance that changes a role, or a later "leave firm" flow) must take the same lock first, or the guard has a hole.
- The lock is a raw query (`tx.$executeRaw`) because Prisma has no `FOR UPDATE`. It bypasses CASL, so it runs only on an `orgId` that came from an already-authorized member row; RLS still applies.

## Compliance

- `apps/api/src/modules/users/__tests__/membership.test.ts`: two concurrent requests in which Owners A and B demote, and separately remove, each other leave at least one Owner. The test must fail when the lock statement is removed (checked once during `/implement`'s red step).
- `correctness-reviewer`: any new code path that sets `role` or deletes a `users` row goes through the locked helper in `membership.service.ts`.

## Alternatives

- **Lock the Owner rows.** Correct for demote-vs-demote under READ COMMITTED (the re-check drops rows that stopped matching), but it misses a row promoted to Owner concurrently and is harder to reason about. Rejected for clarity.
- **SERIALIZABLE.** Correct, but needs a retry loop around `db.run` and turns contention into user-visible 500s if the retry is missing. Rejected as more moving parts.
- **Advisory lock.** Works and needs no table privilege, but the key (a hash of the org id) is invisible in the schema and can collide with unrelated locks. Rejected.
- **Trigger or constraint.** Strongest guarantee, but puts business rules in SQL that the CASL-first design keeps in services, and still needs care with deferred checks for the sole-member delete. Revisit if more writers appear.

## Sources

- PostgreSQL docs, "Explicit Locking: Row-Level Locks" and "Transaction Isolation: Read Committed".
- `shared/neon/prisma/migrations/20261114050000_organization_isolation/migration.sql` (grants and RLS policies).
