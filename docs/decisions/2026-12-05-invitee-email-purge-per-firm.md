# Invitee emails are purged per firm, inside invitation transactions

- Status: Accepted
- Proposed: 2026-12-05 by planner (from the #70 spec, "Personal data retention — decided 2026-12-05: purge at expiry")
- Accepted: 2026-12-05 by Ahmad Danish (owner), with the plan for #70
- Supersedes: none

## Context

The owner decided that an invitee's email is deleted from the invitation when it is revoked, replaced or accepted, and when it expires; the AC says "no later than the next purge run after expiry". Deleting on revoke, replace and accept is part of those writes. Expiry is a moment in time with no write attached, so something has to run.

Folio has no scheduler today: no EventBridge rule, no worker Lambda (the SQS worker is planned), no `pg_cron`. A cross-firm sweep also has to get past forced RLS: `folio_app` sees one firm at a time, and whether the Neon table owner bypasses `FORCE ROW LEVEL SECURITY` is not verified.

Options:

1. Purge expired emails of the current firm at the start of every invitation transaction.
2. A scheduled cross-firm sweep (EventBridge → Lambda, or a scheduled workflow), running as a role that can see every firm.
3. Both.

## Decision

We will purge per firm now (option 1) and add the scheduled sweep when the worker Lambda exists.

- `purgeExpiredEmails(tx)` in `apps/api/src/modules/invitations/invitation.db.ts` runs `UPDATE invitations SET email = NULL WHERE status = 'PENDING' AND expires_at <= now() AND email IS NOT NULL` under the transaction's bound firm. Every invitation transaction calls it first: create, list, revoke (as `folio_app`), lookup and accept (as `folio_invitee`).
- Expiry stays derived (`status = 'PENDING' AND expires_at <= now()`); no status change is needed.
- The pending list never returns an expired invitation.

**Technical justification.** It needs no RLS bypass, no new infrastructure and no new role, and the members page an Owner opens triggers it, so in an active firm an expired email lives at most until the next visit.

**Business justification.** It meets the owner's retention decision for every firm that uses invitations, ships with #70, and defers the infrastructure cost until the worker Lambda that needs a scheduler anyway.

## Consequences

- A firm that stops using invitations keeps expired invitee emails until its next invitation request. This gap is the price of option 1; the owner accepts it, or asks for option 3 inside #70.
- Expired rows keep id, role, inviter and timestamps as the provisioning record, as the spec requires.
- A follow-up issue adds the scheduled cross-firm sweep (option 2) with the worker Lambda.

## Compliance

- `apps/api/src/modules/invitations/__tests__/invitation.controller.test.ts`: an expired invitation's email is `NULL` after the next `GET /invitations` of its firm, and revoke, replace and accept each leave `email` `NULL` (read with `ownerPrisma`).
- `compliance-risk-officer` records the gap against R-invitee-pii-retention until the sweep lands.

## Alternatives

- **Scheduled sweep only.** Deferred: needs a scheduler and a cross-firm role this repo does not have.
- **`SECURITY DEFINER` sweep function.** Rejected: an RLS bypass for a convenience, and it may not bypass forced RLS on Neon at all.

## Sources

- `docs/specs/2026-12-05-owner-invites-member-by-email.md`, "Personal data and abuse" criteria
- `docs/decisions/2026-12-05-invitation-token-binds-firm.md`
