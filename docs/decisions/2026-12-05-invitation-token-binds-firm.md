# Invitation token binds the firm; acceptance uses a narrow role

- Status: Accepted
- Proposed: 2026-12-05 by planner (from the #70 spec, "(ADR) Pre-tenant token lookup")
- Accepted: 2026-12-05 by Ahmad Danish (owner), with the plan for #70
- Supersedes: none

## Context

An invitee opens an invitation link before they belong to the inviting firm. `organizationDb` (`apps/api/src/modules/organizations/organization.db.ts`) sets `app.org_id` only from the caller's own `users` row, and forced RLS hides every row of a firm whose id is not set, so the invitee's transaction cannot see the invitation. Acceptance needs a way to find one invitation by its secret without opening a path that reads across firms.

Options from the spec:

- (a) A `SECURITY DEFINER` function that looks up and accepts by token hash across firms.
- (b) A token that carries the firm id, so the transaction binds to that one firm and RLS stays the only path.
- (c) An extra RLS policy that matches a transaction-local `app.invitation_token_hash`.

The compliance review (2026-12-05) added: the accept path must not reuse the general `organizationDb` handle, and a test must show it cannot read any other table of that firm.

## Decision

We will use option (b), and run every token-holder query under a dedicated least-privilege database role.

- **Token.** `<orgId>.<secret>`: `orgId` is the firm's UUID, `secret` is 32 bytes from `crypto.getRandomValues`, base64url (43 characters). Only `sha256(secret)` is stored, in `invitations.token_hash` (unique). The raw token exists in the API's create response to the BFF and in the email link, nowhere else.
- **Parsing.** The request schema accepts any bounded string. A token that does not split into a valid UUID and a 43-character secret is treated exactly like an unknown one, so a malformed, foreign or wrong token all return the same 404 body.
- **Narrow helper.** `invitationTokenDb(orgId)` in `apps/api/src/modules/invitations/invitation.db.ts` opens one transaction that runs `SET LOCAL ROLE folio_invitee` and sets `app.org_id` to the token's firm. It exposes two operations and no transaction client: `findByTokenHash(tokenHash)` and `accept({ invitationId, tokenHash, newUser })`. Only `InvitationService.lookup` and `InvitationService.accept` call it.
- **The `folio_invitee` role.** `NOLOGIN NOSUPERUSER NOBYPASSRLS`, granted to the runtime roles the same way as `folio_app` (`WITH INHERIT FALSE, SET TRUE`). Privileges: `SELECT, UPDATE` on `invitations`, `INSERT` on `users`, `SELECT (id, name)` on `organizations`, nothing else and no default privileges. The existing `organization_isolation` policies (no `TO` clause) still bind it to the one firm in `app.org_id`.
- **Compare.** The row is fetched by `(org_id, token_hash)` and the stored hash is re-checked with `crypto.timingSafeEqual` before it is used.
- **Acceptance write.** One `folio_invitee` transaction inserts the new `users` row with `ON CONFLICT (org_id, cognito_sub) DO NOTHING` (zero rows means already a member, and the transaction rolls back), then updates the invitation `WHERE status = 'PENDING' AND expires_at > now() AND token_hash = $hash`. Zero rows updated rolls back the insert, so two concurrent accepts create exactly one row.

**Technical justification.** (b) adds no RLS bypass: a token can only ever reach the firm it names, and the database, not code review, stops the accept path from reading `users`, organization fields other than the name, or any table added later. The role narrows `folio_app`; it widens nothing.

**Business justification.** The pre-tenant lookup is the highest-rated risk in the compliance review (R-pretenant-lookup, H×H). A database-enforced boundary closes it with a test an auditor can read, at the cost of one role and five grants.

## Consequences

- The spec's recommendation said (b) "adds no new database role". This decision adds one, deliberately: without it the accept path would run as `folio_app` and could read every table of the firm, which the compliance criterion forbids. If the owner rejects the role, the fallback is (b) under `folio_app` with the narrowing enforced only by the helper's interface, and the compliance test weakens to an interface check.
- The link shows the firm's `orgId` (a UUIDv7, which encodes the firm's creation time). Compliance considers this acceptable; the owner confirms.
- The API returns the raw token to the BFF once, in the create response body. The BFF never logs bodies, and the API logger redacts `*.token`.
- Every later table is invisible to `folio_invitee` unless a migration grants it, which is the intended default.
- `organization.isolation.test.ts`'s "no reachable role is superuser or BYPASSRLS" check now covers `folio_invitee` too.

## Compliance

- `apps/api/src/modules/invitations/__tests__/invitation.db.test.ts`: as `folio_invitee` with a firm bound, `SELECT` on `users` and `SELECT created_at` on `organizations` fail with a permission error; `SELECT name` returns only that firm; an invitation of another firm is not returned for its own hash.
- `apps/api/src/modules/invitations/__tests__/invitation.accept.test.ts`: unknown firm, real firm with a wrong secret, a malformed token, and an expired, used or revoked invitation give byte-identical responses; the stored row holds no raw token; two concurrent accepts create one `users` row.
- `organization.isolation.test.ts` (existing): forced RLS on `invitations`, uuid ids, no BYPASSRLS role reachable from a runtime role.
- `security-reviewer` checks that `invitationTokenDb` is imported only by `invitation.service.ts`.

## Alternatives

- **(a) `SECURITY DEFINER` function.** Rejected: it runs as the table owner, so a bug in its SQL reads across every firm, and the logic moves into SQL that the TypeScript tests reach only indirectly. Under `FORCE ROW LEVEL SECURITY` it also depends on whether the owner has `BYPASSRLS` on Neon, which is not verified.
- **(c) A token-hash RLS policy.** Rejected: a second permissive policy on `invitations` is OR'd with the firm policy, so every future query on the table has to be reasoned about against both.
- **(b) under `folio_app`.** Rejected as the default for the reason in Consequences; kept as the fallback.

## Sources

- `docs/specs/2026-12-05-owner-invites-member-by-email.md`, Open Questions and the compliance acceptance criteria
- `docs/decisions/2026-12-05-several-firms-per-user.md`
- `shared/neon/prisma/migrations/20261114050000_organization_isolation/migration.sql`, `20261123063000_runtime_login_roles/migration.sql`
- PostgreSQL docs, `CREATE POLICY` (policies without `TO` apply to all roles) and column-level `GRANT`
