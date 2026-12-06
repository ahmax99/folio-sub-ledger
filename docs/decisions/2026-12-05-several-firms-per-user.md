# Several firms per user

- Status: Accepted
- Proposed: 2026-12-05 by Claude, at the owner's direction during the #70 spec (rewrites the Proposed `2026-11-21-one-firm-per-user.md`, which was never accepted)
- Accepted: 2026-12-05 by Ahmad Danish (owner)
- Supersedes: none

## Context

S2.2 (#70) lets an Owner invite a colleague by email. The invited person may already belong to another firm: an accountant who contracts for two firms, or a reviewer shared by a network of practices.

Today one Cognito identity is one firm member. `User` carries `orgId` and `role`, and `cognitoSub` is `@unique` (`shared/neon/prisma/schema.prisma`). The `organization` macro resolves the caller's single `users` row from `cognitoSub`; `organizationDb` sets `app.org_id` from that row; CASL is built from the same row (`apps/api/src/modules/organizations/organization.plugin.ts`, `organization.db.ts`, `apps/api/src/modules/auth/permission.ts`).

The compliance review of 2026-12-05 found no framework that forbids several firms per person (SOC 2 CC6, SOC 1, GDPR, accountancy independence codes), on conditions: exactly one active firm per request, checked on the server; nothing crosses between firms; no firm learns of a member's other firms; per-firm audit; removal from one firm leaves the others; MFA. Those conditions are the requirements of this decision.

Options:

1. **One firm per user** (the earlier draft). Lowest risk, but a person who works for two firms needs two email identities.
2. **Several firms per user, one `users` row per firm.** The `users` table stays organization-scoped; `cognitoSub` is unique per firm, not globally.
3. **Several firms per user, a global `users` table plus a `memberships` table.**

## Decision

We will let one Cognito identity belong to several firms, with **one organization-scoped `users` row per firm** (option 2), and **exactly one active firm per request**, named explicitly and checked on the server.

- **Schema.** `cognitoSub @unique` becomes `@@unique([orgId, cognitoSub])`. Each row keeps its own `role`, `name`, `email` and `imagePath`: the row is the firm's member record, and each firm is the controller of it. RLS on `users` does not change; the existing `own_identity` policy already lets a caller read all of their own rows by `app.cognito_sub`.
- **Active firm on the API.** Organization-scoped routes take the active firm as an `X-Org-Id` request header. The `organization` macro resolves the caller's `users` row with `cognitoSub` **and** that `orgId`, and builds `member`, `ability` and `db` from that one row. A missing header resolves the firm only when the caller has exactly one; with several it returns 400. A firm the caller is not a member of returns 404, the same as any other firm's resource today.
- **Active firm on the web.** The firm id is part of the URL of every firm page (`/firms/$orgId/...`). A page passes its route's `orgId` to each server function, and the BFF sends it as `X-Org-Id`. Every organization query key includes the `orgId`. A firm id never lives in a cookie: `auth_session` still holds only the refresh token.
- **Firm chooser.** After sign-in, a caller with one firm goes straight to it; a caller with several firms picks one. A switch navigates to the other firm's URL.
- **Invitations.** Accepting creates a new `users` row in the inviting firm. Acceptance is refused only when the identity is already a member of **that** firm. The inviter still gets no signal about other firms: an email that belongs to another firm gets the same response as an unknown email.
- **Removal.** Removing a member deletes only that firm's row. The Cognito account and the person's other rows stay. Until then, removal (#110, `membership.service.ts`) also deletes the Cognito account, which is right only while an identity has one firm; #109 must drop that step.

**Technical justification.** Option 2 keeps the isolation shape that #56 proved: every row a firm can touch is still organization-scoped with forced RLS, and `member` is still one row. Only the lookup gains a second key. A firm id in the URL ties each request to the page that made it, so two browser tabs open on two firms can never write into the wrong one, which a cookie or a session value shared across tabs cannot promise.

**Business justification.** Accountants who serve several firms are the users who most need a shared sub-ledger, and asking them for a second email is friction at sign-up and a support cost. Doing it now, before R2 adds ledger data, keeps the migration to a single table.

## Consequences

- #70 grows. The web routes under `_authorized/` move under `/firms/$orgId/`; this conflicts with #71, which edits the members page in parallel. Split the tenancy change into its own issue, landed before #70 and #71.
- A person's profile (name, avatar) is per firm. Changing it in one firm does not change it in another.
- Every organization route must carry `X-Org-Id`; a test fails for any organization-scoped server function that does not send it.
- Search indexes, S3 prefixes, exports, AI context and background jobs added later carry the active `orgId`, never the identity alone.
- MFA becomes a requirement (see Compliance). Cognito MFA does not cover Google sign-in, so federated users rely on Google's own second factor.
- Later, a global identity table (option 3) is still possible as a migration that merges rows by `cognitoSub`.

## Compliance

- `organization.isolation.test.ts` gains a fixture user who belongs to two firms: with `X-Org-Id` for firm A they read nothing of firm B, and the role from firm A is never applied in firm B.
- Integration tests: missing `X-Org-Id` with several firms returns 400; an `X-Org-Id` for a firm the caller is not in returns 404; removal from one firm leaves the other row and the caller's access to it.
- Web test: every organization query key includes the `orgId`, and a server function call without an `orgId` fails type checking.
- Every structured log event of an organization route records the active `orgId` and the member id. A firm switch is logged with actor, from-firm, to-firm and time.
- No API response, error or members list reveals that a member belongs to another firm. `security-reviewer` checks this on every diff that touches invitations, members or the firm chooser.
- MFA is required for every user before multi-firm membership ships to production (Cognito `mfa_configuration = "ON"`, today `OPTIONAL` in `infra/main.tf`). Until then, the owner records the risk.

## Alternatives

- **One firm per user.** Rejected by the owner on 2026-12-05: it pushes people who work for two firms to a second email.
- **Global `users` plus a `memberships` table.** Rejected for now: it moves every member reference to a new table, makes `users` a cross-firm table that RLS has to reach through a join, and makes Folio the controller of a shared profile.
- **Active firm in a cookie or in the session.** Rejected: a cookie is shared by every tab, so a write from a stale tab can land in the wrong firm, and `auth_session` must hold only the refresh token.

## Sources

- Compliance briefing, 2026-12-05 (conversation record for #70): permitted with conditions; recommended one firm per user for the MVP; the owner chose several firms.
- #46 signup creates the firm and its Owner; #56 CASL and Postgres RLS isolation
- `.claude/rules/architecture.md`, "Organization isolation" and the auth invariants
