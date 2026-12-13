# Leaving one's last firm deletes the login

- Status: Accepted
- Proposed: 2026-12-13 by planner, at the owner's direction during the #109 plan
- Accepted: 2026-12-13 by Ahmad Danish (owner)
- Supersedes: none

## Context

`2026-12-05-several-firms-per-user.md` (Accepted) says removing a member deletes only that firm's `users` row and that #109 drops the Cognito delete from removal. `2026-12-05-member-removal-deletes-row-then-identity.md` (Accepted) still has `DELETE /users/:id` and "Delete my account" both delete the Cognito identity, through `MembershipService.remove`.

Once one identity can hold several rows, "Delete my account" in one firm is ambiguous. It can mean "leave this firm" or "delete my sign-in". If it always deletes the login, it locks the person out of their other firms. If it never does, a person who leaves their only firm keeps an orphaned Cognito account they cannot remove themselves.

Options:

1. Never delete the identity. Leaving the last firm leaves an orphaned login.
2. Delete the identity when the caller deletes their own row and it was their last `users` row.
3. A separate "delete my login" endpoint, refused while any row remains.

## Decision

We will refine the Removal bullet of `2026-12-05-several-firms-per-user.md`:

- `DELETE /users/me` (`MembershipService.removeSelf`) deletes the caller's row in the **active firm only**, inside the locked last-Owner transaction. After it commits, it counts the caller's remaining `users` rows through the `own_identity` RLS policy (`organizationDb({ cognitoSub })`). When the count is 0, it calls Cognito `AdminDeleteUser`. It responds `{ accountDeleted: boolean }`.
- Admin removal (`DELETE /users/:id`, `MembershipService.remove`) never deletes the Cognito identity.
- The row-then-identity order, the `IDENTITY_DELETE_FAILED` log outcome and the `MEMBER_MESSAGES.partialRemoval` error from `2026-12-05-member-removal-deletes-row-then-identity.md` apply only to the self-delete-last-firm path. `UserNotFoundException` from Cognito counts as success, so two concurrent last leaves both end cleanly.
- The web account page shows **Leave firm** when the caller has another firm and **Delete account** when this is their last one. It acts on the response's `accountDeleted`, not on the firm count it showed. Leave goes to the firm chooser; delete signs out.

**Technical justification.** The count runs after the delete commits, so of two concurrent leaves the later one always sees 0. The `own_identity` policy already lets the caller read all of their own rows and nobody else's, so the count needs no new database privilege.

**Business justification.** A person who works for two firms can leave one without losing the other. A person who leaves their only firm can still delete their sign-in themselves, as GDPR erasure expects, without a support ticket.

## Consequences

- An Owner who removes a member no longer ends that person's login. A removed person who has no other firm can still sign in and reach `/setup` (compliance risk R-orphaned-identity: likelihood L, impact L). They can read nothing of the old firm.
- A failed or timed-out count is treated like a failed Cognito delete: the row is already gone, so the request logs `IDENTITY_DELETE_FAILED` and returns the partial-removal error.
- An invitation accepted in the same instant as a last leave can create a row for an identity that is then deleted. That row cannot be signed in to and is removable by the firm's Owner.
- `2026-12-05-member-removal-deletes-row-then-identity.md` no longer describes admin removal. The owner decides on acceptance whether to mark it `Superseded by` this file or leave it as the record of the self-delete path.

## Compliance

- `apps/api/src/modules/users/__tests__/membership.test.ts`:
  - `DELETE /users/:id` never calls `AdminDeleteUser`.
  - `DELETE /users/me` with a second firm keeps the identity and the other row, and returns `accountDeleted: false`.
  - `DELETE /users/me` on the last row calls `AdminDeleteUser` once and returns `accountDeleted: true`.
  - A rejected `AdminDeleteUser` on that path logs `IDENTITY_DELETE_FAILED` and returns the partial-removal error.
- `security-reviewer`: any new path that deletes a Cognito identity goes through `MembershipService.removeSelf`.

## Alternatives

- **Never delete the identity.** Rejected: it leaves orphaned logins nobody can remove without support.
- **A separate delete-login endpoint.** Rejected for now: it adds an endpoint and a screen for a step that only ever follows leaving the last firm.

## Sources

- Owner decision, 2026-12-13 (#109 planning)
- `docs/decisions/2026-12-05-several-firms-per-user.md`, `docs/decisions/2026-12-05-member-removal-deletes-row-then-identity.md`
