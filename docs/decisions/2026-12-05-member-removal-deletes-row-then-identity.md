# Member removal deletes the row, then the Cognito identity

- Status: Accepted
- Proposed: 2026-12-05 by planner
- Accepted: 2026-12-05 by owner
- Supersedes: none

## Context

Issue #71 lets an Owner remove a member. The owner decided (2026-12-05) that removal deletes both the member's `users` row and their Cognito identity, the same as "Delete my account". Postgres and Cognito cannot be written atomically, so one of them can succeed while the other fails. The spec asks the plan to choose the order and say which failure is acceptable. The compliance review recommends deleting the row first.

Options:

1. **Row first, then Cognito.** A Cognito failure leaves an identity with no firm.
2. **Cognito first, then row.** A database failure leaves a `users` row whose identity is gone.

## Decision

We will remove a member, and delete one's own account, through one endpoint (`DELETE /users/:id`) and one service method, `MembershipService.remove`, which:

1. deletes the `users` row (or, for a firm's only member, the organization) inside the locked last-Owner transaction (`2026-12-05-last-owner-guard-organization-row-lock.md`), and commits;
2. then calls Cognito `AdminDeleteUser` with the member's `cognitoSub`;
3. writes one structured `logger.info` line per request (action, actor member id, target member id, org id, old role, new role, outcome, time; never email or name);
4. on a Cognito failure, returns `AppError('INTERNAL_ERROR', <partial-removal message>)`, reports the error to Sentry with the target's `cognitoSub` as the only identifying context, and logs outcome `IDENTITY_DELETE_FAILED`.

**Technical justification.** Access is decided by the `users` row: the `organization` macro resolves no member once it is gone, so every organization route refuses the person on their next request even if Cognito is still up. The leftover identity can only sign in and land on `/setup`, where it could create a new, empty firm; it can read nothing of the old one. The reverse order can leave a row nobody can sign in as, which still counts as a member (and possibly an Owner) of the firm.

**Business justification.** Removal exists to end access promptly. Row-first guarantees that even under a Cognito outage. The leftover identity is low impact (compliance risk R-orphaned-identity, likelihood L, impact L) and is found through the log line and the Sentry event.

## Consequences

- A partial failure needs a manual Cognito delete (by `cognitoSub`) until an automatic retry exists. The UI tells the Owner the member was removed from the firm but their sign-in account was not deleted.
- The removed person's refresh token stays valid until the Cognito delete succeeds; their requests are still refused because no member row exists.
- Removal is irreversible: no soft delete, no undo. R2 schemas must not cascade-delete member-created data with the `users` row.
- The deleted row is no longer evidence of past access, so the log line is the only record. Its retention is a release question (CloudWatch at no less than 12 months in prod is the compliance recommendation).

## Compliance

- `apps/api/src/modules/users/__tests__/membership.test.ts`: removal deletes the row and calls `AdminDeleteUser` with the target's `cognitoSub`; the removed member's next `GET /users` returns 403; a rejected `AdminDeleteUser` returns an error after the row is gone, the Sentry mock receives no email or name, and the log line has outcome `IDENTITY_DELETE_FAILED`.
- `security-reviewer`: any new path that deletes a member goes through `MembershipService.remove`.

## Alternatives

- **Cognito first.** Rejected: a database failure after the identity is gone leaves a row that still counts toward the firm and the last-Owner rule, with nobody able to sign in as it.
- **Outbox with retried Cognito delete.** Stronger, but needs a queue or table and a worker that do not exist yet. Revisit when the SQS worker lands.

## Sources

- `docs/specs/2026-12-05-owner-changes-member-role-or-removes.md` (owner decision, compliance review)
- `apps/api/src/modules/organizations/organization.plugin.ts` (member resolution per request)
