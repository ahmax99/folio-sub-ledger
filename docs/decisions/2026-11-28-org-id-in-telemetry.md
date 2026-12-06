# orgId appears in telemetry in CloudWatch Logs only

- Status: Accepted
- Proposed: 2026-11-28 by planner
- Accepted: 2026-11-28 by owner
- Amended: 2026-11-29 by owner — `orgId` is also allowed on API log lines (PR #94)
- Supersedes: none

## Context

Answering "which firm does this slowdown hit" needs the organization on each request's telemetry. Spec `docs/specs/2026-11-28-service-metrics-cloudwatch-emf.md` lists the options: never; log property only; Sentry tag; hashed Sentry tag; metric dimension. The owner chose log property only (2026-11-28).

## Decision

We will put `orgId` in CloudWatch Logs only: as a property on the API's per-request EMF line, and as a field on API log lines (with `requestId` and `memberId`, added by PR #94). It goes nowhere else in telemetry.

- **Source.** In both places, the value is read only from the `member.orgId` the `organization` macro resolves server-side. Headers, query, body and path parameters are never read for it, so a caller cannot write an arbitrary value into the line.
- **Never a dimension.** Billed metrics are kept 15 months and cannot be deleted per tenant, so no request-derived value becomes a dimension.
- **Never in Sentry.** No tag, context, breadcrumb or span attribute carries `orgId`; Sentry is a third party.
- **Never `userId` or the Cognito sub** in an EMF line, as a dimension or a property.
- Logs Insights widgets aggregate by route and never list `orgId` values; the operator filters by one firm only when investigating.

The reason: per-firm diagnosis is the cheapest way to tell a tenant-specific slowdown from a global one, and CloudWatch Logs already holds the pseudonymous `userId` with the same retention, so the data stays in the account.

## Consequences

- Easier: one Logs Insights filter answers "is it one firm?".
- Harder: CloudWatch Logs is in scope for tenant deletion (R7), both the EMF lines and the API log lines. There is no per-tenant purge; deletion is retention expiry (30 days prod, 7 days dev). `docs/compliance/data-inventory.md` states this.
- A later OTel + AMP move must keep these rules: `orgId` stays out of metric labels and out of Sentry.

## Compliance

- `apps/api/src/lib/__tests__/requestMetrics.privacy.test.ts`: `orgId` is present on organization routes and equals the seeded member's org; an attacker-supplied `orgId` in header, query, body or path never appears; `userId` and the Cognito sub never appear.
- `apps/api/src/config/__tests__/telemetry.contract.test.ts`: `orgId` is not in any `Dimensions` array.
- `apps/api/src/config/__tests__/sentry.test.ts`: a Sentry test transport records no `orgId` value across organization requests.

## Alternatives

- **Never.** Leaves "which firm" unanswerable without joining request logs by hand.
- **Sentry tag, hashed or not.** Sends a tenant identifier (or a linkable hash) to a third party.
- **Metric dimension.** Billed per firm, kept 15 months, and not deletable per tenant.
