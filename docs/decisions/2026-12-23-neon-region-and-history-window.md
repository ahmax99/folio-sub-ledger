# Move the database and the app to a US region, and keep 7 days of database history

- Status: Proposed
- Proposed: 2026-12-23 by planner (issue #180)
- Accepted:
- Supersedes: none

## Context

Two settings must be chosen before Folio holds real client data (#180). Both are in `infra/locals.tf`:

- **Region.** `neon_region_id = "aws-ap-southeast-1"` (Singapore), the same for dev and prod. The AWS resources (Lambdas, Secrets Manager, S3, Cognito) are in `var.aws_region`, which CI takes from `vars.AWS_REGION`. The runbook (Google OAuth redirect URI, `docs/runbook.md`) and `infra/vars/tfvars.example` use `ap-northeast-1` (Tokyo); the deployed value is to be confirmed by the owner. If it is Tokyo, every database call already crosses from Tokyo to Singapore. CloudFront's certificate, the WAF and Lambda@Edge are in `us-east-1` whatever `aws_region` is (`infra/providers.tf`).
- **History window.** `neon_history_retention_seconds = 21600` (6 hours). Neon's history is the only backup of the database. Records that must last, such as `portfolio_renames` (#172), have no other copy.

The accepted MVP jurisdiction is US federal income tax (`docs/decisions/2026-12-20-mvp-jurisdiction-us-federal.md`). That ADR sets tax rules, not where data lives. So it does not by itself require a US region. The firms Folio sells to are US firms, though, so their client data now crosses to Singapore. Whether that needs transfer terms in the firms' contracts is to be checked with a lawyer.

**A region change replaces the Neon project.** Neon fixes a project's region at creation, and moving means a new project plus a data migration ([Regions](https://neon.com/docs/introduction/regions)). In Terraform, a new `region_id` forces a replacement of `neon_project`, and `prevent_destroy` makes that plan fail (`infra/modules/database/main.tf`, `docs/decisions/2026-11-21-neon-projects-managed-by-terraform.md`). That ADR already gives the path: run `destroy.yml` for the environment (release, destroy, delete the project), change the region, then re-apply. Nobody drops `prevent_destroy` or runs `state rm` by hand. The migrate job then replays the migrations and writes a new runtime secret (`set-up-runtime-credential.sh`). While the database holds only synthetic data this costs a teardown and a bring-up. Once it holds client data, it also needs a dump and restore or logical replication into the new project, and a downtime window ([Migrate to another Neon region](https://neon.com/docs/import/migrate-neon-to-another-region)).

**The AWS region should move with it.** Every API request makes database calls from the backend Lambda. A Lambda in one region and a database in another adds a cross-region round trip to each of them. So moving Neon to the US without moving `aws_region` makes the app slower, unless `aws_region` is already a US region. Moving `aws_region` touches:

- `vars.AWS_REGION` in both GitHub environments, and `TF_VAR_aws_region` in `deploy.yml`, `destroy.yml`, `terraform-plan.yml` and `toggle-maintenance.yml`.
- A new Cognito user pool. Existing sign-ins do not carry over, so every user signs up again (acceptable before real users; to be confirmed by the owner). Its domain contains the region, so the Google OAuth redirect URI must be registered again on each OAuth client (`docs/runbook.md`, D6 and the prod equivalent).
- New S3 buckets, Secrets Manager secrets, Lambdas, CodeDeploy apps, alarms and dashboards, all through `destroy.yml` and a re-apply.
- The central ECR registry, which is in `var.aws_region` of the shared-services account (`local.ecr_registry`). Its repositories are owned by the org repo (`ahmax99-aws-org`), which must create them, or replicate to them, in the new region.
- Not CloudFront, its certificate or the WAF, which stay in `us-east-1`.

**History lengths by Neon plan** ([History window](https://neon.com/docs/postgres/backup-restore/history-window)):

| Plan   | Default | Maximum                 | History storage |
| ------ | ------- | ----------------------- | --------------- |
| Free   | 6 hours | 6 hours, capped at 1 GB | No charge       |
| Launch | 1 day   | 7 days                  | $0.20/GB-month  |
| Scale  | 1 day   | 30 days                 | $0.20/GB-month  |

Which plan the Neon organization is on is to be confirmed by the owner. The current 6 hours is the Free maximum. Launch and Scale have no minimum monthly fee. Compute is $0.106 per CU-hour on Launch and $0.222 on Scale, and storage is $0.35/GB-month on both ([Usage and cost calculations](https://neon.com/docs/introduction/usage-calculations)). History storage grows with the volume of changes kept, not with the database size. At today's synthetic data volume it is a few cents a month. At a few GB of changes a week, 7 days costs around $1 a month.

The cited Neon pages give one rate for every region, so the region choice itself changes no Neon price; the cost of a move is the teardown and bring-up above. AWS prices differ slightly by region and are not compared here.

Options:

1. **Region:** (a) stay in `aws-ap-southeast-1`; (b) `aws-us-east-1` (N. Virginia); (c) `aws-us-east-2` (Ohio); (d) `aws-us-west-2` (Oregon). All three US regions run Postgres ([Regions](https://neon.com/docs/introduction/regions)).
2. **History window:** 6 hours (Free), 1 day, 7 days (Launch maximum) or 30 days (Scale maximum). A separate scheduled `pg_dump` backup is a further option on any plan.

## Decision

Recommended, for the owner to accept or change:

- **Region.** We will move both environments to Neon `aws-us-east-1` and `aws_region = "us-east-1"`, before any real client data. We will do it through `destroy.yml` and a re-apply, one environment at a time, dev first.
- **History window.** We will keep 7 days of history in prod (`history_retention_seconds = 604800`), on Neon's Launch plan. Dev can stay at 6 hours.
- The Terraform change is a separate issue after this ADR is Accepted. This ADR changes no Terraform file.

**Technical reason.** `us-east-1` keeps the database, the Lambdas and the edge services (CloudFront, its certificate, the WAF, Lambda@Edge) in one region, and it is the region where Neon offers every product. Moving while the database holds only synthetic data costs a teardown and a bring-up, with no data migration. Seven days lets an operator restore after a mistake that nobody saw for days, which 6 hours does not. Neon's history window page suggests 7 days for production.

**Business reason.** US firms' client data stays in the US, which is simpler to explain in a security questionnaire and may avoid transfer terms (to be checked with a lawyer). History costs cents to about a dollar a month at MVP volume. Compute on Launch is the lower rate.

## Consequences

- Easier: one region for the whole stack; a one-week restore window; no cross-border transfer for US firms.
- Harder: the move needs a teardown of each environment, new Cognito users, and the org repo to provide ECR in `us-east-1`. It is cheap only while there is no real data, so it is due before the first real firm.
- A 7-day window also keeps an erased client name recoverable for 7 days, not 6 hours. The runbook entry "Erase a client name from rename history" and the data inventory must then say 7 days.
- Leaving the Free plan adds a monthly bill for compute, storage and history.
- If the owner keeps Singapore, the firms' contracts may need transfer terms (to be checked with a lawyer), and the data inventory and subprocessor list keep naming Singapore.

## Compliance

- Manual review: the Terraform change that follows shows `region_id`, `aws_region` and `history_retention_seconds` in its PR plan. The `infra-reviewer` checks that it goes through `destroy.yml` and keeps `prevent_destroy`.
- `docs/compliance/data-inventory.md` and `docs/compliance/subprocessors.md` name the region and the history window in force.

## Alternatives

- **Stay in Singapore.** No teardown now. Rejected as the recommendation: the firms are in the US, and a later move needs a data migration and downtime.
- **`aws-us-east-2` or `aws-us-west-2`.** Equally valid US regions for the database. Not recommended because the edge services already sit in `us-east-1`, and `us-west-2` does not offer every Neon product.
- **Move Neon only, keep `aws_region`.** Cheaper (no Cognito or ECR change), but each database call crosses regions unless `aws_region` is already a US region.
- **30 days on Scale.** More reach, at twice the compute rate. Not needed at MVP volume; revisit when R7 sets retention.
- **Keep 6 hours and add a nightly `pg_dump` to S3.** Gives days of backups on the Free plan, but adds a job, a bucket with client data, and a second place an erased name must be removed from.

## Sources

- Neon, [Regions](https://neon.com/docs/introduction/regions) (region fixed at creation; region list), last updated 2026-11-21.
- Neon, [History window](https://neon.com/docs/postgres/backup-restore/history-window) (plan limits, $0.20/GB-month, 7-day production recommendation), last updated 2026-11-29.
- Neon, [Usage and cost calculations](https://neon.com/docs/introduction/usage-calculations) (compute and storage rates). Read on 2026-12-23; prices may change.
- Neon, [Migrate to another Neon region](https://neon.com/docs/import/migrate-neon-to-another-region).
- `docs/decisions/2026-11-21-neon-projects-managed-by-terraform.md`, `docs/decisions/2026-12-20-mvp-jurisdiction-us-federal.md`, `docs/decisions/2026-12-21-portfolio-rename-records.md`.
- The history storage estimate is not measured. Check the Neon usage dashboard before deciding.
