# Service metrics are CloudWatch EMF lines written straight to stdout

- Status: Accepted
- Proposed: 2026-11-28 by planner
- Accepted: 2026-11-28 by owner
- Supersedes: none

## Context

The operator needs aggregate answers (p95 per route, cold-start rate, database share of request time) that neither Sentry nor the built-in `AWS/Lambda` metrics give. Spec `docs/specs/2026-11-28-service-metrics-cloudwatch-emf.md` records the owner's choice among four options: OTel SDK + collector extension → Amazon Managed Service for Prometheus; OTel SDK + collector → CloudWatch; Sentry metrics; CloudWatch Embedded Metric Format (EMF) through the existing pino loggers.

## Decision

We will emit service metrics as CloudWatch EMF records, one JSON line per event, written by each app (`apps/api/src/config/metrics.ts`, `apps/web/src/config/metrics.server.ts`) straight to a synchronous `pino.destination` on stdout, with no logger in between. The shared `createServiceMetrics` in `@shared/config` holds the emitter and the cold-start rule, so both apps run one copy. A logger would add its own `level` field, which pino cannot drop, and an asynchronous write could cross the Lambda freeze and reach CloudWatch late. Lambda extracts the metrics from the log stream, so there is no flush before freeze, no extension, no Dockerfile change and no network call on the request path.

- **One contract.** Metric names, units, dimension sets, property keys, the error-class list and the route placeholders live once in `@shared/config` (`shared/config/src/schemas/telemetry.model.ts`). Both apps build records through its `buildEmfRecord`, and the privacy tests read its allowlist.
- **Split form.** Billed metrics carry only the dimensions `service` and `environment`, whose values come from deploy configuration, never from a request. Per-route, per-status and per-tenant detail are EMF properties: searchable in Logs Insights, not billed. The contract caps billed metric × dimension combinations at 15 per environment.
- **OTel semantic-convention names** (`http.server.request.duration`, `http.route`, `faas.coldstart`, `db.client.operation.duration`, `url.template`, `error.type`), so moving to OpenTelemetry later swaps the exporter, not the names.
- **Allowlist.** An EMF line holds only keys the contract lists. The writer is not a logger, so no request binding and none of pino's own `level`, `time`, `pid`, `hostname` or `msg` can join a line. Never allowed: emails, names, `userId` or the Cognito sub, wallet addresses, transaction hashes, amounts, quantities, prices, raw URLs or query strings, SQL text or bind values, bodies, headers.
- **Sentry stays the only trace backend**, with log forwarding (`enableLogs`, pino or console capture) off.

Technical reason: EMF is the AWS-native metrics path for Lambda and needs nothing but stdout. Business reason: about $6/month for both environments (10 billed metrics × 2 accounts), no new subprocessor, and no collector to run.

## Consequences

- Easier: adding a metric is a contract entry plus one emitter call; telemetry never leaves the AWS account; a later OTel move keeps every name.
- Harder: per-route alarms are impossible, because route is not a dimension. Per-route views are Logs Insights queries, which scan log data per refresh.
- The CloudWatch Logs groups now hold `orgId` (see `docs/decisions/2026-11-28-org-id-in-telemetry.md`).
- Revisit triggers: R4 (worker Lambda and model metrics), the operator needing a per-route page, or steady traffic making Logs Insights scans cost more than an AMP workspace.

## Compliance

- `apps/api/src/config/__tests__/telemetry.contract.test.ts`: billed combinations ≤ 15; no `Dimensions` entry other than `service` and `environment`.
- `apps/api/src/lib/__tests__/requestMetrics.privacy.test.ts` and `apps/web/src/lib/__tests__/metrics.privacy.server.test.ts`: every key of every captured EMF line parses against the contract's strict schema, and seeded sensitive values never appear in the output.
- `apps/api/src/config/__tests__/sentry.test.ts` and `apps/web/src/features/error/server/__tests__/sentryConfig.server.test.ts`: Sentry log forwarding stays off.

## Alternatives

- **OTel SDK + ADOT collector extension → AMP.** Rejected for now: an extension in both images, a flush before freeze, an AMP workspace and Grafana to read it. It returns at the revisit triggers.
- **OTel SDK + collector → CloudWatch.** Same runtime cost as above for the same storage EMF reaches directly.
- **Sentry metrics.** Puts tenant-labelled aggregates with a third party and ties metrics to the Sentry plan quota.

## Sources

- AWS, "Specification: Embedded metric format" (CloudWatch User Guide).
- OpenTelemetry semantic conventions for HTTP, FaaS and database client metrics.
