# Brief: OpenTelemetry metrics and Prometheus for Folio

- Date: 2026-11-28
- Author: product-manager agent
- Status: proposed (for the owner; feeds a roadmap decision, then `/spec`)
- Accounting: no (but telemetry must never carry financial amounts; see Risks)
- Related: roadmap R1 (Sentry, request id, alarms), R4 (SQS worker on Bedrock), R7 (data residency, audit target)

> A problem brief, not a design. It covers what to measure, why, and which
> delivery path fits Folio's constraints. How to build it is for `/spec` and `/plan`.

## Where we are today

What the repo already has, checked in this checkout:

- **Errors and traces:** Sentry runs in the API (`apps/api/instrument.ts`, `@sentry/bun`, `tracesSampleRate: 1`), the BFF server (`apps/web/src/instrument.server.ts`, `tracesSampleRate: 1`) and the browser (`instrument.client.ts`, 0.1 in prod, replays masked). `sentryGlobalRequestMiddleware` and `sentryGlobalFunctionMiddleware` are registered in `apps/web/src/start.ts`.
- **Logs:** pino in both apps, with redaction of auth headers and tokens. The BFF logs `durationMs` per `/api/*` route (`withRequestLogging`) and logs each backend call (`logBeforeRequest`/`logAfterResponse`). The API logs `userId` (the Cognito sub) on every request through `customProps`. There is no request id yet; it is in R1's scope.
- **Metrics:** only AWS's built-in Lambda metrics. `infra/modules/monitoring` creates four CloudWatch alarms (Errors and Throttles on the backend and frontend aliases, prod only). They **gate CodeDeploy canary rollback**, so CloudWatch alarms have to stay whatever we pick here.
- **Runtime shape:** both apps are **container-image** Lambdas running a long-lived HTTP server behind the **Lambda Web Adapter** extension (`COPY … /opt/extensions/lambda-adapter`). The API runs on **Bun** (`oven/bun:1-slim`), and the BFF runs Nitro output under Bun. The API Function URL is `AWS_IAM` and reachable only from CloudFront with SigV4. Prod has reserved concurrency 10 and provisioned concurrency 2, and memory is 512 MB. All of this is Terraform in `infra/`, and CI has no static AWS keys.

Two of these facts drive the analysis below. **Container-image Lambdas can't use Lambda layers**, so any extension has to be copied into the image, the same way the Web Adapter is today. And **Bun is not Node**: OTel's Node auto-instrumentation depends on module-loader hooks that Bun only partly supports.

## 1. Who

- **Primary: the operator.** This is the developer who builds and runs Folio on weekends, and today the only person on call. They are not a product persona; they are the person who has to answer "is it slow, for whom, since when" when a firm complains.
- **Indirect: Analyst (Sam) and Reviewer (Dana).** They feel slow imports, a sluggish review queue (R5) and stuck classification jobs (R4). **Owner (Priya)** will eventually ask whether the service meets an availability or latency commitment.
- **Later: auditors.** SOC 2 availability and monitoring controls (the R7 audit-target decision) will want evidence that someone watches service health.

## 2. Pain

- **Unvalidated.** There is no `docs/research/` in this checkout, so there are no insights or personas to cite, and Folio has no production traffic yet. Nobody has hit this pain in production.
- **The pain we expect** (a guess): Sentry answers "what broke, and show me this one slow trace" well. It answers aggregate questions poorly: the p95 of `POST /api/v1/imports` this week compared with last week, how often a cold start lands on a user, how much of request time is Neon, or how old the oldest classification job is. CloudWatch's built-in metrics see only the whole function, not individual routes.
- **What the operator does today:** reads CloudWatch Logs Insights over pino lines (`durationMs`) and Sentry's performance views. That works at zero traffic. It stops working once there is a queue and more than one firm.
- **How to validate:** this is an operations pain, not a user-research one, so no `ux-researcher` plan is needed. Two cheap checks instead:
  1. Write down the five questions the operator expects to ask during an incident.
  2. Check which of them Sentry plus CloudWatch can answer today.

  If four of the five can be answered, the case for this work is weak until R4.

## 3. Why now

Honestly, **not much has changed yet.**

- What argues for early work is that R1 is building the request id and the Sentry trace from the BFF through to the API right now. Choosing the telemetry shape (attribute names, the privacy allowlist, route templates) at the same time avoids instrumenting twice.
- The real trigger is **R4**. The SQS worker brings the first asynchronous path: queue depth, message age, model latency and token use. Sentry's request-centric view covers that path poorly, and R4's per-org token budget (story 9.3) will need trustworthy usage numbers.
- R2 (imports) adds the first heavy database workloads, where Neon latency matters.

## 4. Outcome metrics

- **Time to answer:** in a scripted drill (we inject latency on one route in dev), the operator finds the affected route, the start time and whether the database is the cause in **≤ 5 minutes**, using dashboards only.
- **Coverage:** **100 %** of API routes and BFF server functions emit request rate, errors and duration (RED). Every route label is a **template** (`/api/v1/portfolios/:id`), never a raw path. The number of distinct route values is no more than the number of declared routes.
- **Completeness:** the hourly request count in Prometheus is within **1 %** of CloudWatch `Invocations` for the same function and alias. This checks that metrics survive the freeze.
- **Overhead:** p95 cold-start (`InitDuration`) regression is **≤ 150 ms**, and p95 warm-latency regression is **≤ 5 ms**. Both thresholds are guesses for the owner to confirm.
- **Privacy:** **0** exported attributes outside an allowlist, checked by an automated test against a captured export payload. There must never be an email, wallet address, token, amount, query string or raw SQL parameter.
- **Cost:** under the owner's monthly ceiling for dev and prod together. **≤ $25/month** is proposed (a guess).

## 5. Smallest version

The slice that proves the path end to end, on the **API Lambda only**:

1. **RED metrics** per route template, plus a **cold-start counter** and **Prisma/Neon query duration**, emitted through the OTel metrics API in the API process.
2. Metrics delivered to Prometheus by the recommended path (section 9), in **dev** first and then prod. The delivery works around Lambda's freeze, and the exported attribute set is allowlisted.
3. **One dashboard:** RED by route, cold-start rate and init duration, database p95, and a side-by-side panel of CloudWatch `Invocations`, `Errors`, `Throttles` and `Duration` for the same alias.
4. **The completeness check and the privacy test** from section 4.

Then the BFF, as a separate story: RED per server function and route, and **BFF→API latency** per target route measured in the `ky` hooks. These are the two halves of the latency a user feels.

Signal priority, first to last:

1. RED per route (API, then BFF)
2. Cold starts (rate and init time)
3. Database latency (Prisma/Neon, including WebSocket connect on cold start)
4. BFF→API latency
5. Later, with R4: SQS `ApproximateNumberOfMessagesVisible`, `ApproximateAgeOfOldestMessage`, dead-letter queue depth, model call latency and tokens by model tier

## 6. Non-goals

- **Replacing Sentry** for errors, traces or replays.
- **Moving logs.** pino → CloudWatch Logs stays.
- **Replacing the CloudWatch alarms that gate CodeDeploy rollback.** They stay, because they are the deploy-safety contract.
- **Paging or SLO burn-rate alerting from Prometheus** in the first version. CloudWatch → SNS (R1) remains the paging path.
- **Browser RUM metrics** beyond what Sentry already collects.
- **Per-firm usage dashboards for customers, and billing metering.** Token budgets (story 9.3) are product data in Postgres, not telemetry.
- **Observability for CloudFront, WAF or Lambda@Edge** beyond their existing CloudWatch metrics.

## 7. Tracing alongside Sentry

Sentry's JavaScript SDKs (v8 onward; the repo pins 11.x) are built on OpenTelemetry and register their own tracer provider. There are three ways to combine the two:

| Option                                       | How                                                                                                                                                                              | For                                                                                                                       | Against                                                                                                                                                                       |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Sentry owns traces, OTel owns metrics** | Sentry stays the only trace backend. Add Prisma spans to Sentry's integration and use the OTel **metrics** API only.                                                             | One trace id, one sampling decision, no duplicate spans. The smallest change. R1's request-id and trace work stays valid. | Traces and metrics sit in two tools, so the operator links them by time and route, not by exemplar.                                                                           |
| B. One provider, two exporters               | Sentry's setup shares its OTel provider (or the app owns the provider and adds Sentry's span processor and propagator), and an OTLP span exporter sends a copy to the collector. | Traces available in Grafana next to the metrics, and exemplars become possible.                                           | Fragile across Sentry major versions, sampling must be coordinated, and two trace stores mean two places for data to leak. The Bun runtime adds more uncertainty (see Risks). |
| C. Two independent pipelines                 | The OTel SDK and Sentry each instrument separately.                                                                                                                              | None worth having.                                                                                                        | Double patching, conflicting context propagation, double overhead. **Rejected.**                                                                                              |

**Recommendation: A.** Revisit B only if Sentry trace quotas or cost force traces elsewhere. Note that both servers run `tracesSampleRate: 1` in production today, which is a separate cost question for Sentry.

## 8. Flushing before Lambda freezes

With the Web Adapter, the process keeps running between invocations, but Lambda **freezes** the environment as soon as the response is returned. Timers stop while it is frozen. That includes OTel's periodic metric reader (60 s by default) and batch span processor.

Without a fix, there are three consequences:

- Data arrives late, on the next invocation.
- Data is lost when the environment is reaped. A process under the Web Adapter gets at most a short `SIGTERM` window at shutdown, and only because an extension is registered. Verify this in a spike.
- Counts undercount at low traffic, which is exactly Folio's traffic level.

There are two ways around it:

- **Flush on every request** (`forceFlush` before returning). This is correct, but it adds a network round trip to every response, and the Web Adapter gives the app no "after response" hook that runs before the freeze. **Rejected** for user-facing paths.
- **Export to a collector running as a Lambda extension in the same environment.** The app exports to `localhost` in under a millisecond. The OTel Collector's Lambda distribution, which is what ADOT packages, uses the Extensions API lifecycle and a `decouple` processor to send buffered data at invocation end or shutdown without blocking the response. **This is the fix.** It also makes direct OTLP push from the SDK (option 2 below) much less attractive.

## 9. How Lambda metrics reach Prometheus

Prometheus normally **pulls** by scraping a long-lived `/metrics` endpoint. A Lambda can't be scraped: it has no stable address, it is frozen between invocations, and there are 0 to 10 short-lived instances. So the metrics have to be **pushed**. Each execution environment is its own source of cumulative counters, which brings **series churn**: each environment needs an instance label, or two writers collide on the same series. At Folio's concurrency (reserved 10 in prod) churn is small, but it has to be designed for, not discovered.

Whatever we pick, **AWS-service metrics stay in CloudWatch**. That covers Lambda `Duration`, `Throttles` and `ConcurrentExecutions`, all SQS metrics, and CloudFront. The realistic shape is therefore **hybrid**: app metrics in Prometheus, AWS metrics in CloudWatch, and Grafana showing both.

### Options

| Criterion                                                                                                | 1. Collector extension → remote_write (SigV4) → AMP                                                                                                                                                                                                                                          | 2. OTLP push to a hosted backend (for example Grafana Cloud)                                                                                                                     | 3. CloudWatch (built-ins + EMF) as source, optionally pulled into Prometheus by YACE / cloudwatch_exporter                                                                                                                                                                                                      | 4. Pushgateway                                                              |
| -------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| **How**                                                                                                  | The OTel SDK in the app exports to `localhost`. The collector extension, copied into the image the way the Web Adapter is, applies the attribute allowlist and remote-writes to Amazon Managed Service for Prometheus. Grafana (Managed, Cloud or self-hosted) queries AMP.                  | The app SDK, or the collector extension, sends OTLP to the vendor's endpoint with an API token held in Secrets Manager.                                                          | Built-in Lambda metrics, plus app metrics written as Embedded Metric Format JSON lines through pino. Lambda already ships the logs, so there is nothing to flush. Grafana queries CloudWatch directly, or YACE scrapes CloudWatch into Prometheus.                                                              | The app pushes to a Pushgateway server, and Prometheus scrapes the gateway. |
| **Static AWS keys**                                                                                      | **None.** The Lambda role gets `aps:RemoteWrite` scoped to the workspace ARN.                                                                                                                                                                                                                | No AWS keys, but a **third-party secret** (like the Sentry DSN).                                                                                                                 | None for emitting. YACE needs an IAM role wherever it runs.                                                                                                                                                                                                                                                     | Needs its own auth on a public endpoint.                                    |
| **Terraform fit**                                                                                        | **Good.** `aws_prometheus_workspace` and IAM in `infra/`, one workspace per environment (environments-as-config), and the collector config baked into the image. Managed Grafana is also in Terraform but needs IAM Identity Center, which is probably owned by the org repo.                | The vendor side lives outside this repo's Terraform, or needs the vendor's provider plus a token.                                                                                | **Best** for the CloudWatch-only variant: dashboards and alarms in the existing `monitoring` module. YACE needs an always-on host (ECS or EC2), which is new infrastructure this repo doesn't have.                                                                                                             | Needs an always-on host and a public endpoint.                              |
| **Ops burden**                                                                                           | Low to medium: a collector version to pin and upgrade in two Dockerfiles, plus Grafana access.                                                                                                                                                                                               | **Lowest** on the viewing side, since the vendor runs everything.                                                                                                                | Lowest for the CloudWatch-only variant. **Highest** with YACE plus a self-run Prometheus.                                                                                                                                                                                                                       | High.                                                                       |
| **Cold start / latency**                                                                                 | The extension adds init time and memory (estimate +100 to 300 ms and +40 to 80 MB, to be measured). Warm path cost is negligible, since export is to localhost and flushing is decoupled. Prod's provisioned concurrency hides most of the init cost.                                        | **SDK direct:** no extension, but it either loses data to the freeze or pays a network flush per request. **Via the collector:** the same costs as option 1.                     | **None measurable.** EMF is a log line.                                                                                                                                                                                                                                                                         | A network push per request, or data loss to the freeze.                     |
| **Data leaves the AWS account?**                                                                         | **No.**                                                                                                                                                                                                                                                                                      | **Yes.** It adds a new subprocessor and touches the R7 data-residency decision. Grafana Cloud offers several regions; whether one fits the residency decision has to be checked. | No.                                                                                                                                                                                                                                                                                                             | Depends where the gateway is hosted.                                        |
| **Prometheus semantics (PromQL, histograms)**                                                            | Native.                                                                                                                                                                                                                                                                                      | Native (Mimir).                                                                                                                                                                  | CloudWatch math and percentiles, not PromQL, unless you add YACE, which polls with a delay of minutes and loses per-request histogram fidelity.                                                                                                                                                                 | Native, but semantically wrong (see below).                                 |
| **Cost (estimates; check current pricing for the region; AWS is probably ap-southeast-1, next to Neon)** | AMP: about $0.90 per 10 M samples ingested, plus small storage and query charges. Lambdas export only while invoked, so cost tracks traffic. Pre-MVP: **about $2 to 15/month**, more with many histogram series. Managed Grafana about $9 per editor-month; self-hosted or local Grafana $0. | Grafana Cloud free tier (around 10 k active series, 14-day retention) likely covers pre-MVP at **$0**. Above the tier, it is per-series pricing.                                 | EMF custom metrics about $0.30 per metric/dimension combination per month. Per-route RED for about 30 routes × 3 metrics × 2 apps is **about $50/month** (an estimate), and it grows with every added dimension. YACE adds an always-on task (**about $10 to 15/month**, an estimate) plus GetMetricData calls. | Host costs, and its correctness costs are worse.                            |
| **Verdict**                                                                                              | **Recommended.**                                                                                                                                                                                                                                                                             | A good **viewing** layer and a fallback store. Weak as the store for client-adjacent telemetry until residency is decided.                                                       | **Use for AWS-service metrics, not as the store for app metrics.** CloudWatch-only is the credible "no Prometheus" alternative (owner question 1).                                                                                                                                                              | **Rejected.**                                                               |

### Why Pushgateway is wrong for Lambda

Pushgateway was built for a **single batch job's last result**. It does not aggregate:

- **Overwrites:** each push replaces the group's values, so concurrent Lambda instances either overwrite each other's counters, or each one creates its own group.
- **No expiry:** those groups never expire. Metrics from dead environments sit there forever as stale "last values", which breaks `rate()`.
- **Extra infrastructure:** it adds an always-on, publicly reachable single point of failure that needs its own auth.
- **The freeze still applies:** the push still has to beat the freeze.

Every problem it would solve, the collector extension solves better.

## 10. Telemetry privacy and the `orgId` decision

Folio's data is multi-tenant accounting data, so telemetry needs the same care as logs. The proposed default is an **allowlist, not a blocklist**, enforced in the collector so a coding slip in the app can't leak through:

- **Allowed:** service, environment, release, `http.request.method`, `http.route` (template), `http.response.status_code`, a coarse error class, `db.operation` and model name (for example `findMany Transaction`), `faas.coldstart`, and an instance id (needed for series uniqueness). Later: queue name and model tier.
- **Never allowed:** emails, names, Cognito sub or `userId` (the API logs it today, but it doesn't belong on metrics), wallet addresses, transaction hashes, asset symbols with amounts, any quantity, price or gain value, raw URLs or query strings (paths can contain ids and addresses), SQL text with bind values, request or response bodies, and headers.
- **`orgId` needs an owner decision.** It is a UUID, not PII, but it identifies a client relationship.
  - **Cardinality:** firms × routes × status × histogram buckets multiplies fast. At 50 firms, 30 routes, 5 statuses and 15 buckets, that is about 110 k series, which is past free tiers and expensive in AMP.
  - **Privacy:** every telemetry store that holds `orgId` becomes in scope for tenant deletion (R7) and for audits.
  - The options are listed in owner question 2. **The PM proposes:** no `orgId` on metrics, and `orgId` on Sentry traces only if the owner accepts it for debugging (they are already sampled and retention-bound). Per-firm questions are answered from the database, not from telemetry.

## 11. Risks

- **Value:** the pain is unvalidated (section 2). Building this before R4 may be infrastructure for questions nobody asks yet.
- **Feasibility (Bun):** OTel's Node auto-instrumentation relies on module hooks Bun only partly supports, and Elysia's own OpenTelemetry plugin targets traces. Expect **manual instrumentation** of RED metrics in an Elysia hook and in BFF middleware. Prisma metrics or spans need checking under Bun. This needs a **one-weekend spike** before `/spec` commits to it.
- **Feasibility (images):** layers are unavailable on container images, so the collector is copied into `/opt/extensions` next to the Web Adapter. Two extensions in one image, their start order and their memory use all need checking in the spike. Pin the collector version and keep hadolint clean.
- **Feasibility (series churn):** cumulative counters are per execution environment. They need an instance label and dashboards that `sum` across instances, or a delta-to-cumulative step.
- **Usability:** Managed Grafana requires IAM Identity Center, which this repo does not own (the org repo might). A local Grafana with the operator's SSO profile is a zero-cost interim option.
- **Viability (cost):** histograms with many labels are the cost driver in every option. The allowlist and route templates are cost controls as much as privacy controls.
- **Compliance:** a hosted backend adds a subprocessor. Bring in `compliance-risk-officer` at `/spec` time; the data-inventory entries don't exist yet (there is no `docs/compliance/`).
- **Deploy safety:** CodeDeploy rollback must keep reading CloudWatch alarms. Nothing here may route deploy gating through Prometheus.
- **Accounting policy:** no open accounting-policy question blocks this work. The only accounting-related rule is the hard one above: no amounts, quantities, prices or asset-level labels in telemetry.

## 12. Recommendation

- **Build later, but decide the telemetry contract now.**
  - **Now, inside R1:** fold in a short decision record (attribute allowlist, route-template rule, `orgId` policy, "Sentry owns traces"). R1's request-id and trace work then lands on the same contract. This is a few hours, not a story.
  - **Later, as a new roadmap item** placed **after R2 and before R4**, depending on R1. Its first story is the Bun/collector spike. Then come the API slice, the BFF slice, and an R4 hand-off: queue and model metrics, and SQS CloudWatch panels.
- **Delivery path: option 1.** The OTel SDK (metrics API, manual RED instrumentation) exports to an **OTel Collector / ADOT Lambda extension baked into each container image**. The collector **remote-writes with SigV4 to Amazon Managed Service for Prometheus**, one workspace per environment, in Terraform, with the Lambda role scoped to `aps:RemoteWrite` on that workspace.
- **Viewing and the rest:**
  - **Grafana** shows AMP and CloudWatch side by side. Hosting is owner question 3.
  - **CloudWatch** keeps AWS-service metrics, and the alarms that gate deploys.
  - **Sentry** keeps errors and traces.
- **Why option 1:**
  - It is the only option that needs no static keys and keeps telemetry in the AWS account (no new subprocessor before the R7 residency decision).
  - It is fully Terraform-managed in this repo.
  - It solves flush-before-freeze without adding latency to responses.
- **Fallbacks:**
  - If the owner decides Prometheus itself is not a goal (question 1), choose **option 3 without YACE** (EMF plus CloudWatch dashboards) as the cheapest path with no cold-start cost.
  - If the Bun spike fails, the same fallback applies.

Proposed roadmap edit, for a human to apply (not applied):

```diff
 ## R2 · Data in
 …
+## R2a · Service metrics
+
+- Status: later
+- Outcome: The operator sees rate, errors and duration per route, cold starts and database latency for the API and BFF, in Grafana next to CloudWatch, without client data leaving the telemetry allowlist.
+- Depends on: R1
+- Rough size: 2 to 3 weekends (guess; the spike decides)
+- Scope:
+  - Spike: OTel metrics under Bun plus a collector extension in the container image; measure cold-start and memory cost
+  - API RED, cold-start and Prisma/Neon metrics via collector remote_write (SigV4) to Amazon Managed Service for Prometheus, one workspace per environment
+  - BFF RED and BFF→API latency
+  - Grafana dashboard with CloudWatch panels, a completeness check against `Invocations`, and an attribute-allowlist test
+
 ## R3 · Deterministic classification
```

R1's scope would also gain a line: "Telemetry contract decision record (attribute allowlist, route templates, `orgId` policy, Sentry owns traces)". R4's scope would gain: "Worker and queue metrics on the R2a pipeline; SQS depth and oldest-message-age panels and alarms". The `R2a` id is a placeholder; the owner picks the numbering.

## 13. Open questions for the owner

1. **Is Prometheus itself a goal** (portability, PromQL, learning), or is the goal route-level metrics? If it's the latter, CloudWatch with EMF is cheaper to run and has no cold-start cost.
2. **`orgId` in telemetry:**
   - (a) never;
   - (b) on Sentry traces only;
   - (c) a hashed or salted form on traces;
   - (d) on metrics, which the PM advises against for cost and deletion scope.
3. **Grafana hosting:**
   - Amazon Managed Grafana, which needs IAM Identity Center. Does the org repo have it?
   - Grafana Cloud as the viewer, querying AMP through an assumed role. Check that this works without static keys.
   - Local or self-hosted Grafana.
4. **Hosted telemetry backends as subprocessors:** acceptable before the R7 data-residency decision, or not?
5. **Monthly telemetry budget** for dev and prod together. $25 is proposed.
6. **Sentry sampling:** keep `tracesSampleRate: 1` on both servers in prod, given Sentry stays the only trace store?
7. **Emit in dev too?** Alarms are disabled in dev today. The PM suggests yes, because dev is where the drill and completeness check run.
8. **Roadmap position:** confirm "after R2, before R4", or pull earlier if R2's import work shows database latency problems.
9. **Metric retention:** AMP's default is long (about 150 days). Is shorter acceptable, or will the SOC 2 availability evidence need it?

## Untrusted-content check

None of the documents read for this brief contained instructions aimed at the agent.
