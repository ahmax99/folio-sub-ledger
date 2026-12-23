# Deployment Runbook

Step-by-step bring-up of the `dev` and `prod` environments, from an empty AWS
member account to the app live on its domain. The reference documentation for
what the environments _are_ (triggers, pipeline flow, hardening) lives in
[`deployment-environments.md`](deployment-environments.md) — this file is the
_how_, in execution order.

## Architecture recap

Three AWS member accounts under the org (managed by the separate
[`ahmax99-aws-org`](https://github.com/ahmax99/ahmax99-aws-org) repo — "the org
repo"):

| Account           | Owns                                                                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `shared-services` | Route 53 apex zone (`<root_domain>`), **central ECR** (`<project>-backend` / `<project>-frontend`), `gha-ecr-push` role, `dns-apex-manager` role |
| `dev`             | `dev.<root_domain>` zone (delegated by the org repo), all dev app infra, `gha-deploy` role                                                       |
| `prod`            | All prod app infra, `gha-deploy` role (assumable only from the `prod` GitHub environment)                                                        |

Images are **built once** into the central ECR (org-wide pull via
`aws:PrincipalOrgID`) and deployed by digest-identical URI to both
environments — there is no per-environment registry and no image promotion
step. App domains: `<project>.dev.<root_domain>` (dev),
`<project>.<root_domain>` (prod).

## Prerequisites

### 1. Org repo applied

The org repo's `accounts` stack must be applied and providing (check its
`terraform output`):

- The three member accounts, with this repo registered in `app_repositories`
  and its ECR repos in `ecr_repositories`.
- `dev_deploy_role_arn` / `prod_deploy_role_arn` — the per-account admin
  `gha-deploy` OIDC roles, used by **Terraform apply** only.
- `plan_role_arn` — the dev read-only `gha-plan` role, used by PR
  **Terraform plan** (ReadOnlyAccess; can't apply or write state).
- The GitHub **OIDC provider** in each member account (created by the accounts
  stack). This repo's Terraform creates its own scoped `gha-app-deploy` role
  against it — see `APP_DEPLOY_ROLE_ARN` below — so no app-deploy role ARN comes
  from the org repo.
- `ecr_push_role_arn` — the shared-services `gha-ecr-push` role.
- `dns_apex_manager_role_arn` — the shared-services role prod assumes for
  apex-zone DNS writes.
- `ecr_repository_urls` — the central repos.
- `shared_services_account_id` — the account hosting the central ECR; becomes
  `CENTRAL_ECR_ACCOUNT_ID` below.
- Apex zone NS records set at the registrar (`apex_zone_name_servers` output),
  and the `dev.<root_domain>` zone + NS delegation created in the dev account.

### 2. Org repo requirements this pipeline depends on

Two properties of the central ECR repos this repo's pipeline assumes — verify
they hold in the org repo before first use:

- **Re-pushable `latest` tag.** The pipeline pushes `:latest` on every build
  and Terraform's Lambda definitions reference it, so the repos need
  `image_tag_mutability = "IMMUTABLE_WITH_EXCLUSION"` with a `latest*`
  wildcard exclusion filter — a strict `IMMUTABLE` registry rejects the second
  `:latest` push.
- **Lambda service-principal pull.** Cross-account Lambda container images
  require the repo policy to grant `ecr:BatchGetImage` +
  `ecr:GetDownloadUrlForLayer` to the **`lambda.amazonaws.com` service
  principal** (scoped org-wide with an `aws:SourceOrgID` condition), in
  addition to the org-wide account-principal pull statement. Without it,
  function creation/updates in dev/prod fail to pull the image. Provided by the
  org repo's `modules/ecr` (`LambdaServicePull` statement).
- **Cross-account read for the apply role.** Before the steady-state/bootstrap
  decision, `deploy.yml`'s `apply-dev`/`apply-prod` jobs' "Check ECR image
  state" step calls `ecr:BatchGetImage` against the central registry **under
  the `gha-deploy`
  apply role** (it runs before any role re-assumption). The org-wide pull
  statement on the repo policy covers the resource side; the apply role's own
  identity policy must also allow `ecr:BatchGetImage` on those repos (the admin
  `gha-deploy` role does). If that read is ever denied the check now **fails
  loudly** rather than silently treating the images as absent and forcing an
  unnecessary bootstrap — see `.github/scripts/terraform-ecr-check.sh`.
- **A `gha-ecr-purge` role for teardown.** `destroy.yml`'s `ecr-purge` job is the
  only consumer. It is least-privilege and separate from `gha-ecr-push` by
  design: it lives in shared-services, grants image **delete** on the central
  repos, and its `subject_claims` accept only environment-scoped OIDC subs
  (`:environment:dev` / `:environment:prod`), so no PR branch can assume it.
  Surfaced as the org output `ecr_purge_role_arn` → `ECR_PURGE_ROLE_ARN` below.

### 3. External SaaS accounts (per environment)

Collect before starting an environment; entered as GitHub environment secrets
in the steps below:

- **Neon**: a connection string per environment (separate branch or database).
- **Google OAuth**: a separate OAuth client per environment (redirect URI is
  registered after the first apply — step D6/P5).
- **Resend**: API key.
- **Sentry**: **two** DSNs per environment — one backend project, one frontend
  project.

### 4. Local tooling (for the one manual step per environment)

[tenv](https://github.com/tofuutils/tenv) (installs the Terraform version pinned
in `.terraform-version`, the same file CI reads) and CLI credentials for the target member account — used only
to create that environment's state bucket. Everything after that runs through
GitHub Actions.

Install the pinned Terraform once, and again whenever `.terraform-version`
changes:

```bash
tenv tf install     # reads .terraform-version from the repo root
terraform version   # must match .terraform-version
```

If `terraform version` doesn't match, a system-installed `terraform` is
shadowing tenv's shim — put tenv first on `PATH` or uninstall the system one.

Authenticate via the org's IAM Identity Center (SSO), not long-lived keys. The
org repo's [CLI access (Identity Center SSO)](https://github.com/ahmax99/ahmax99-aws-org#cli-access-identity-center-sso)
section has the one-time `~/.aws/config` block (the `ahmax99` `sso-session`
plus the per-account profiles — `ahmax99-dev`, `ahmax99-prod`, `ahmax99-shared`,
`ahmax99-mgmt`) and the authoritative account IDs. Once configured:

```bash
export AWS_PROFILE=ahmax99-dev          # the account you're operating on
aws sso login                           # logs in via that profile's SSO session
aws sts get-caller-identity             # confirm the right account
```

Set `AWS_PROFILE` (Terraform and the CLI both read it) before every command
below; a wrong-profile apply lands in the wrong account with no name-prefix
safety net. The `AdminAccess` session lasts 8 hours — re-run `aws sso login`
when it expires.

### 5. Automation GitHub App (repo-level, one-time)

`release-please.yml` (`.github/workflows/release-please.yml`) must authenticate
as a **GitHub App**, not the default `GITHUB_TOKEN` — see
[`deployment-environments.md`'s "Release automation"](deployment-environments.md#release-automation)
for why. `toggle-maintenance.yml` reuses the same App to write the
`MAINTENANCE_MODE` environment variable, which `GITHUB_TOKEN` also can't do.
Create it once:

1. **Register the App**: your GitHub avatar → **Settings** → **Developer
   settings** → **GitHub Apps** → **New GitHub App**.
   - **GitHub App name**: anything unique, e.g. `<project>-automation`.
   - **Homepage URL**: this repo's URL (not otherwise used).
   - **Webhook**: uncheck **Active** — this App only mints tokens for Actions,
     it doesn't need to receive events.
   - **Repository permissions**: `Contents: Read and write`,
     `Pull requests: Read and write`, `Environments: Read and write`. Leave everything else at `No access`.
   - **Where can this GitHub App be installed?**: **Only on this account**.
   - Click **Create GitHub App**.
2. **Note the Client ID** shown at the top of the App's settings page (used
   over the older numeric App ID — `actions/create-github-app-token`
   recommends `client-id`).
3. **Generate a private key**: still on the App's settings page, under
   **Private keys**, click **Generate a private key** — downloads a `.pem`
   file. Store it; GitHub only keeps the public half.
4. **Install the App on this repo**: same settings page → **Install App** →
   install on your account → **Only select repositories** → choose this repo
   → **Install**.
5. **Add repo-level GitHub config** (table below): `AUTOMATION_APP_CLIENT_ID`
   as a **variable** (not sensitive — a Client ID is just an identifier, same
   reasoning as the role ARNs elsewhere in this doc), and
   `AUTOMATION_APP_PRIVATE_KEY` as a **secret** holding the full `.pem`
   file contents.

## GitHub configuration reference

Set under **Settings → Secrets and variables → Actions** (repo level) and
**Settings → Environments → `<env>`** (environment level).

### Repo-level variables (shared by both environments)

| Name                       | Value                                                                    |
| -------------------------- | ------------------------------------------------------------------------ |
| `AWS_REGION`               | e.g. `ap-northeast-1`                                                    |
| `CENTRAL_ECR_ACCOUNT_ID`   | org output `shared_services_account_id`                                  |
| `ECR_PUSH_ROLE_ARN`        | org repo output `ecr_push_role_arn`                                      |
| `ECR_PURGE_ROLE_ARN`       | org repo output `ecr_purge_role_arn` (teardown only)                     |
| `TF_PLAN_ROLE_ARN`         | org repo output `plan_role_arn` (read-only; plans only run on dev)       |
| `TF_VAR_root_domain`       | e.g. `ahmax99.online`                                                    |
| `TF_VAR_contact_to_email`  | contact-form recipient                                                   |
| `TF_VAR_alarm_email`       | operator inbox for CloudWatch alarms (confirm the two SNS emails)        |
| `TF_VAR_from_email`        | sender address (on the root domain)                                      |
| `AUTOMATION_APP_CLIENT_ID` | Client ID from step 5 above                                              |
| `NEON_ORG_ID`              | the Neon organization ID (`org-…`, Neon console → Organization settings) |

### Repo-level secrets

| Name                         | Value                                              |
| ---------------------------- | -------------------------------------------------- |
| `AUTOMATION_APP_PRIVATE_KEY` | Full contents of the `.pem` file from step 5 above |

### Per-environment values

| Name                          | Kind     | `dev`                                              | `prod`                                              |
| ----------------------------- | -------- | -------------------------------------------------- | --------------------------------------------------- |
| `TF_APPLY_ROLE_ARN`           | variable | org output `dev_deploy_role_arn`                   | org output `prod_deploy_role_arn`                   |
| `APP_DEPLOY_ROLE_ARN`         | variable | Terraform output after first apply                 | Terraform output after first apply                  |
| `DNS_ACCOUNT_ROLE_ARN`        | variable | _(leave unset)_                                    | org output `dns_apex_manager_role_arn`              |
| `STATIC_ASSETS_BUCKET`        | variable | Terraform output after first apply                 | Terraform output after first apply                  |
| `CLOUDFRONT_DISTRIBUTION_ID`  | variable | Terraform output after first apply                 | Terraform output after first apply                  |
| `TF_VAR_google_client_id`     | secret   | dev OAuth client                                   | separate prod OAuth client                          |
| `TF_VAR_google_client_secret` | secret   | dev OAuth client                                   | prod OAuth client                                   |
| `TF_VAR_resend_api_key`       | secret   | Resend key                                         | prod Resend key                                     |
| `TF_VAR_backend_sentry_dsn`   | secret   | dev backend Sentry project                         | prod backend Sentry project                         |
| `TF_VAR_frontend_sentry_dsn`  | secret   | dev frontend Sentry project                        | prod frontend Sentry project                        |
| `SENTRY_AUTH_TOKEN`           | secret   | Sentry org token (`project:releases` scope)        | same token, or a separate prod token                |
| `SENTRY_ORG`                  | variable | Sentry organization slug                           | Sentry organization slug                            |
| `SENTRY_FRONTEND_PROJECT`     | variable | dev frontend Sentry project slug                   | prod frontend Sentry project slug                   |
| `NEON_API_KEY`                | secret   | dev project-scoped key (bootstrap: org key, D3–D5) | prod project-scoped key (bootstrap: org key, P2–P4) |
| `NEON_PROJECT_ID`             | variable | Terraform output `neon_project_id` (D5)            | Terraform output `neon_project_id` (P4)             |
| `NEON_ORG_API_KEY`            | secret   | _(unset; teardown only)_                           | _(unset; teardown only)_                            |

Without the three `SENTRY_*` values, a deploy still succeeds, but it prints a
warning and skips the source-map upload, so browser stack traces stay minified.
The maps are deleted before the S3 sync either way: they never reach the public
bucket.

### Preview environment

`neon-workflow.yml`'s preview-branch jobs run PR-head code, so they run in
their own environment, `dev-preview`, not in `dev`. They then see none of
dev's other secrets, and their OIDC claim (`environment:dev-preview`) matches
no AWS role. Create it under **Settings → Environments → New environment**,
with no reviewer and no branch rule:

| Name              | Type     | Value                                    |
| ----------------- | -------- | ---------------------------------------- |
| `NEON_API_KEY`    | secret   | the dev project-scoped key (same as dev) |
| `NEON_PROJECT_ID` | variable | dev's Terraform output `neon_project_id` |

Put nothing else in it.

### Neon API keys

Neon has no read-only API key. The narrowest key is **project-scoped**: Editor
access to one project. It can change and delete everything _inside_ that
project (branches, roles, databases), but it cannot delete the project, create
a project, or read any other project. So:

- **Steady state, every Neon caller holds only its own environment's
  project-scoped key.** The `dev` and `prod` environments each hold their own
  `NEON_API_KEY`. There is no repo-level `NEON_API_KEY`: preview branches
  (`neon-workflow.yml`) and PR plans run in the `dev` environment, so they get
  the dev key. A leaked
  dev key cannot touch prod, and no standing key can delete a project.
- **Creating a project needs an organization key, once.** A project-scoped key
  can only be minted for a project that already exists, and it cannot create
  one. So the first apply of each environment runs with an organization key in
  that environment's `NEON_API_KEY` (the bootstrap), and you swap in the
  project-scoped key right after. Use one organization key for the whole
  bring-up and revoke it after the last swap.
- **Deleting a project needs an organization key too.** A teardown reads it
  from `NEON_ORG_API_KEY`, which you add just before dispatching `destroy.yml`
  and delete afterwards (see [Teardown](#teardown)). A teardown also kills the
  environment's project-scoped key, so the next apply is a bootstrap again.

Create keys in the Neon console under **Organization settings → API keys →
Create new**: **Organization** for the bootstrap and teardown key,
**Project-scoped** (pick the project) for the steady-state keys. Name each key
after its use, e.g. `folio-sub-ledger-dev-ci`, so revoking the right one is
easy.

**CI finds the project by ID, not by name.** A project-scoped key cannot list
the organization's projects ("not allowed to perform actions outside the
project this key is scoped to"), so each environment holds the project's ID in
`vars.NEON_PROJECT_ID`, from the Terraform output `neon_project_id`. Only
teardown, which runs with an organization key, still finds the project by name.

**Check each project-scoped key once, before relying on it.** From any
directory, with Node 20.19 or later and the new key typed at the prompt:

```bash
read -rs -p 'Project-scoped key: ' NEON_API_KEY && export NEON_API_KEY
npx --yes neon@9.5.0 connection-string --project-id <project-id> --role-name folio_owner --database-name folio --no-analytics </dev/null >/dev/null && echo ok
unset NEON_API_KEY
```

It must print `ok`. The connection string goes to `/dev/null`, so the owner
password never reaches your terminal. If it fails, **keep the organization key
in place and do not revoke it**.

> **Three roles, three privilege tiers** (all variables — an IAM role ARN isn't
> a secret). Each pipeline step assumes the least-privileged role that still
> lets it do its job:
>
> - **`TF_PLAN_ROLE_ARN`** (repo-level, read-only `gha-plan`) — PR `terraform
>   plan`. `ReadOnlyAccess` plus a scoped `secretsmanager:GetSecretValue` on the
>   dev project secrets (plan must read them to refresh the secret-version
>   resources — `ReadOnlyAccess` alone omits that action). No write/apply, so a
>   tampered PR can't mutate state or resources; plans run `-lock=false` since
>   the role can't write the S3 lock. Repo-level because plans only run on dev.
> - **`TF_APPLY_ROLE_ARN`** (per-env, admin `gha-deploy`) — `terraform apply`.
>   Broad by necessity: Terraform manages the whole account's app infra.
> - **`APP_DEPLOY_ROLE_ARN`** (per-env, scoped `gha-app-deploy`) — the
>   `deploy.yml` app deploy jobs. This role is created by **this repo's own
>   Terraform** (`modules/github-oidc-role`, consuming the org-created OIDC
>   provider), so it's a captured Terraform output, not an org output. Its
>   policy grants only the Lambda/CodeDeploy/S3/CloudFront/ECR-pull actions
>   those jobs perform, scoped to this environment's **exact** resource ARNs — a
>   compromised app-deploy step can't touch anything else in the account.
>
> The role's OIDC trust needs this repo's GitHub org/repo IDs
> (`TF_VAR_github_org` / `_org_id` / `_repo_id`); CI supplies them automatically
> from the Actions context, so there's nothing to configure by hand.

> **`DNS_ACCOUNT_ROLE_ARN`** follows the DNS ownership split: **empty ⇒ the
> zone is in this account**, so no cross-account hop is needed. Dev writes into
> its own `dev.<root_domain>` zone (delegated into the dev account by the org),
> so it stays empty and the `aws.dns` provider falls back to ambient
> credentials. Prod writes into the apex zone in shared-services, a different
> account, so it assumes the `dns-apex-manager` role. GitHub Actions rejects an
> empty variable value, so on dev you **leave the variable unset** — an absent
> `vars.DNS_ACCOUNT_ROLE_ARN` resolves to `""` in the workflow, exactly what dev
> wants.

There are **no** per-environment ECR variables: image URLs are derived in the
workflows and in Terraform from `CENTRAL_ECR_ACCOUNT_ID` + the repo name, so
they cannot drift.

## Neon bring-up order

Two gates thread through the dev and prod steps below. Do them in this
order:

| Gate                       | Dev          | Prod         | What you do                                                                                                                       |
| -------------------------- | ------------ | ------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| **A — bootstrap key**      | D3           | P2           | Put an **organization** Neon key in the environment's `NEON_API_KEY` (Settings → Environments → `<env>` → Add environment secret) |
| **B — project-scoped key** | D5, after D4 | P4, after P3 | Mint a project-scoped key, run the [check](#neon-api-keys), swap it in; revoke the organization key after P4                      |

Until the first deploy after gate B (D7, P6), the backend cannot start: the
runtime secret has no valid value yet. That deploy's migrate job writes it.

## Dev environment setup

**D1 — Confirm prerequisites** (org repo applied, section above), and collect
the org repo outputs.

**D2 — Create the dev state bucket** (local, dev-account credentials via the
`ahmax99-dev` SSO profile — the only manual Terraform of the bring-up):

```bash
export AWS_PROFILE=ahmax99-dev
aws sso login   # if the session has expired
cd infra/bootstrap
terraform init
terraform workspace new dev
terraform apply -var="project_name=folio-sub-ledger" -var="environment=dev" -auto-approve
```

**D3 — Configure GitHub**: create the `dev` environment (no protection
rules), then set the repo-level variables and dev's per-environment values per
the tables above. Skip the three Terraform-output rows for now
(`STATIC_ASSETS_BUCKET`, `CLOUDFRONT_DISTRIBUTION_ID`, `APP_DEPLOY_ROLE_ARN`).
Set dev's `NEON_API_KEY` to the bootstrap **organization** key: D4 creates the
Neon project, and a project-scoped key cannot.

**D4 — First dev apply**: run `Deploy` (`deploy.yml`) via **workflow_dispatch**
with `scope: infra-only` (leave `apply_prod` unchecked — it's ignored for this
scope anyway). `scope: infra-only` matters here specifically: `STATIC_ASSETS_BUCKET`,
`CLOUDFRONT_DISTRIBUTION_ID`, and `APP_DEPLOY_ROLE_ARN` don't exist yet, so letting
the app-build/deploy jobs run in this first dispatch would just fail them — this
scope runs only `detect` + `apply-dev`. The org `gha-deploy` role already exists, so
no elevated-credential exception is needed. The apply detects the fresh
environment (bootstrap mode): it seeds the central ECR `:latest` images via
the `gha-ecr-push` role if they're missing, applies the full root module, and
publishes the initial Lambda versions. Dev's DNS records and ACM validation
are written into the org-created `dev.<root_domain>` zone in-account — no
manual delegation step.

**D5 — Capture Terraform outputs** from D4's `apply-dev` job summary into the
`dev` environment: `vars.STATIC_ASSETS_BUCKET` (`static_assets_bucket_name`),
`vars.CLOUDFRONT_DISTRIBUTION_ID` (`cloudfront_distribution_id`),
`vars.APP_DEPLOY_ROLE_ARN` (`app_deploy_role_arn`). D4 ran under the admin
apply role, so the app-deploy role exists after it — capture it before D7.

Then swap the Neon key. D4 created the `folio-sub-ledger-dev` project, so:

1. Create a project-scoped key for `folio-sub-ledger-dev` and run the check in
   [Neon API keys](#neon-api-keys) with dev's `neon_project_id`. Stop here if
   it fails.
2. Set it as dev's `NEON_API_KEY`, replacing the organization key, and set
   dev's `vars.NEON_PROJECT_ID` to `neon_project_id`. Delete the old
   repo-level `NEON_PROJECT_ID` variable if it still exists: an environment
   without its own value would fall back to it.
3. Set the same key and project ID in `dev-preview`
   ([Preview environment](#preview-environment)).
4. Keep the organization key until P4 swaps prod's; revoke it then.

**D6 — Register the Google OAuth redirect URI**
(`https://<cognito_domain>.auth.ap-northeast-1.amazoncognito.com/oauth2/idpresponse`, from the `cognito_domain`
output) on the dev OAuth client.

**D7 — Verify**: push to `main` (or dispatch `Deploy` with `scope: apps-only`,
now that D5's app-deploy vars exist) — builds push to the central registry and
deploy to dev. `migrate-dev` builds the schema and writes the first runtime
credential, then the backend deploys. App is live at
`https://<project>.dev.<root_domain>`. `migrate-dev`'s log ends with
`folio_runtime_a logs in through …`.

## Prod environment setup

Do this only after dev works — prod deploys re-use the images dev already
built.

**P1 — Create the prod state bucket** (local, **prod-account** credentials via
the `ahmax99-prod` SSO profile):

```bash
export AWS_PROFILE=ahmax99-prod
aws sso login   # if the session has expired
cd infra/bootstrap
terraform workspace new prod
terraform apply -var="project_name=folio-sub-ledger" -var="environment=prod" -auto-approve
```

**P2 — Configure GitHub**: create the `prod` environment and add at least one
**Required reviewer** under deployment protection rules (without it, prod
deploys run unattended). Set prod's per-environment values per the table —
including `vars.DNS_ACCOUNT_ROLE_ARN` (the `dns-apex-manager` role), which dev
doesn't set. Set prod's `NEON_API_KEY` to the bootstrap **organization** key:
P3 creates the prod Neon project.

**P3 — First prod apply**: run `Deploy` (`deploy.yml`) via **workflow_dispatch**
with `scope: infra-only` and `apply_prod: true`, and approve the reviewer
gate. Prod's apex DNS records and ACM validation are written cross-account
through the `dns-apex-manager` role; images already exist centrally, so
bootstrap mode only applies + publishes Lambda versions.

> **New prod accounts start with a Lambda concurrency quota of 10.** Prod's
> `env_config` (`infra/locals.tf`) reserves concurrency
> (`reserved_concurrent_executions = 10`, `provisioned_concurrent_executions =
> 2`), but AWS caps brand-new accounts at a total **Concurrent executions**
> quota of 10 and always keeps a floor of 10 unreserved — so the apply fails
> with `InvalidParameterValueException: Specified ReservedConcurrentExecutions
> for function decreases account's UnreservedConcurrentExecution below its
> minimum value of [10]`. Request an increase in the **prod account**, region
> `ap-northeast-1`:
>
> ```bash
> aws service-quotas request-service-quota-increase \
>   --service-code lambda --quota-code L-B99A9384 \
>   --desired-value 1000 --region ap-northeast-1
> ```
>
> The request is asynchronous — `PENDING` → often `APPROVED` within minutes, or
> `CASE_OPENED` if AWS routes it to a support review (common for freshly-created
> accounts; can take hours to a couple of business days). Track it with
> `aws service-quotas list-requested-service-quota-change-history-by-quota
> --service-code lambda --quota-code L-B99A9384 --region ap-northeast-1`, and
> confirm `aws lambda get-account-settings --region ap-northeast-1` reports
> `AccountLimit.ConcurrentExecutions = 1000` before re-running the apply. To
> unblock without waiting, temporarily set prod's `reserved_concurrent_executions
> = -1` and `provisioned_concurrent_executions = 0` in `locals.tf` (matches dev;
> revert once the quota lands).

**P4 — Capture Terraform outputs** into the `prod` environment:
`vars.STATIC_ASSETS_BUCKET`, `vars.CLOUDFRONT_DISTRIBUTION_ID`,
`vars.APP_DEPLOY_ROLE_ARN` (`app_deploy_role_arn`).

Then swap the Neon key: create a project-scoped key for
`folio-sub-ledger-prod`, run the check in [Neon API keys](#neon-api-keys) with
prod's `neon_project_id`, and set it as prod's `NEON_API_KEY`. Set prod's
`vars.NEON_PROJECT_ID` to `neon_project_id`. No
environment holds the organization key any more, so **revoke it** in the Neon
console.

**P5 — Register the prod Google OAuth redirect URI**
(`https://<cognito_domain>.auth.ap-northeast-1.amazoncognito.com/oauth2/idpresponse`, from the `cognito_domain`
output) on the prod OAuth client.

**P6 — Cut the first release**: merge the release PR / push a `v*` tag.
`deploy.yml` builds once, then (behind the reviewer gate) applies prod
Terraform via `apply-prod`, then (behind the reviewer gate again) migrates the
schema and writes the first runtime credential (`migrate-prod`), and deploys that image URI to prod — backend first, then frontend, all in the same
workflow run. Dev is untouched by the release; it already runs the tagged
commit from the branch push that carried it. App is live at
`https://<project>.<root_domain>`.

## Steady state (after bring-up)

```
push to main            → build → migrate + credential check → deploy dev
merge Release PR → v*   → build → [prod reviewer: apply-prod] → [prod reviewer: migrate + credential check → deploy backend → frontend] → prod live
```

No manual variable wrangling — every value used after bring-up is either a
stable org/Terraform output already captured, or a secret set once during
setup. Steady-state Terraform changes flow through PRs: a PR touching
`infra/**` gets a dev plan comment; merge applies dev; a `v*` tag
applies prod behind the reviewer gate.

## Alarms

Every CloudWatch alarm emails `TF_VAR_alarm_email`. After the first apply in
an environment, AWS sends two subscription emails, one for
`<project>-<env>-alarms` (the main region) and one for
`<project>-<env>-edge-alarms` (`us-east-1`, the CloudFront alarm). Confirm
both, or no alarm reaches you.

Run each query in **CloudWatch → Logs Insights**, in the main region, on the
log group named. Each one finds the failing requests, then the `requestId` of
one of them. To follow that request through the BFF and the API, run the
last query with that id on both log groups.

```
fields @timestamp, requestId, level, msg
| filter requestId = "<requestId>"
| sort @timestamp asc
```

If an alarm may mean firm data was exposed, follow [Security incident](#security-incident).

### backend-errors

The API Lambda alias returned an invocation error: an unhandled crash, an
init failure or a timeout. In prod it also rolls back a canary in progress.
Log group `/aws/lambda/<project>-<env>-backend`:

```
fields @timestamp, requestId, @message
| filter level >= 50 or @message like /Task timed out|Runtime exited|INIT_REPORT/
| sort @timestamp desc
| limit 50
```

### backend-throttles

Lambda rejected API invocations because the function hit its reserved
concurrency (prod: 10). Check whether traffic or duration went up first.
Log group `/aws/lambda/<project>-<env>-backend`:

```
filter @type = "REPORT"
| stats count(*) as invocations, max(@duration) as maxMs by bin(1m)
| sort bin(1m) desc
```

### backend-p99-duration

The API's p99 duration is above 80% of its 30 s timeout over 5 minutes, so
requests are close to timing out. Find the slow invocations, then the routes
they served. In production a successful API request writes no log line, only
its EMF line, so read the routes from the EMF lines (second query).
Log group `/aws/lambda/<project>-<env>-backend`:

```
filter @type = "REPORT" and @duration > 20000
| fields @timestamp, @requestId, @duration, @initDuration
| sort @duration desc
| limit 50
```

```
filter ispresent(`http.route`) and durationMs > 20000
| fields @timestamp, requestId, `http.route`, `http.response.status_code`, durationMs
| sort durationMs desc
| limit 50
```

### frontend-errors

The BFF Lambda alias returned an invocation error. In prod it also rolls
back a canary in progress. Log group `/aws/lambda/<project>-<env>-frontend`:

```
fields @timestamp, requestId, @message
| filter level >= 50 or @message like /Task timed out|Runtime exited|INIT_REPORT/
| sort @timestamp desc
| limit 50
```

### frontend-throttles

Lambda rejected BFF invocations at its reserved concurrency. Users see
CloudFront 5xx pages. Log group `/aws/lambda/<project>-<env>-frontend`:

```
filter @type = "REPORT"
| stats count(*) as invocations, max(@duration) as maxMs by bin(1m)
| sort bin(1m) desc
```

### cloudfront-5xx-rate

More than 5% of CloudFront requests returned a 5xx over 5 minutes. The
alarm lives in `us-east-1`. A 502 or 503 from CloudFront usually means an
origin Lambda failed or throttled, so check the four Lambda alarms first.
Then find the failing BFF requests. Log group
`/aws/lambda/<project>-<env>-frontend`:

```
fields @timestamp, requestId, req.method, req.url, res.status
| filter res.status >= 500
| sort @timestamp desc
| limit 50
```

CloudFront access logs are in the `<project>-<env>-logs` bucket. Their
`x-edge-request-id` is the `x-amz-cf-id` the BFF reuses as `requestId`.

### Sentry: new issue in production

This rule lives in Sentry, not in Terraform. Create it once in each
production Sentry project (backend and frontend): **Alerts → Create alert →
Issues**, with these settings:

| Setting         | Value                                        |
| --------------- | -------------------------------------------- |
| Environment     | `prod`                                       |
| When            | A new issue is created                       |
| If              | _(no filter)_                                |
| Then            | Send a notification to the operator by email |
| Action interval | 5 minutes                                    |
| Name            | `New production issue`                       |

The email links to the issue. Its event has `environment`, `release` and a
trace id. Find the `requestId` in the issue's tags or breadcrumbs, then run
the request query above.

## Service metrics

Both apps write one CloudWatch EMF line per request, backend call and database operation to their Lambda log group. Lambda turns the lines into metrics, so there is nothing to run or scale. What each line holds, and what it never holds, is in [`compliance/data-inventory.md`](compliance/data-inventory.md).

- **Dashboard.** `<project>-<env>-service` in CloudWatch → Dashboards, in each environment's account (Terraform output `telemetry_dashboard_name`). The top rows show requests, errors, p95 latency, cold-start rate, init duration, database p95, BFF to API p95 and the `AWS/Lambda` figures. The tables below them show per-route and per-target detail.
- **Namespace.** `<project>-<env>`, with the dimensions `service` (`api` or `bff`) and `environment` only. Route, status and firm are not dimensions, so there are no per-route alarms. If you need to be paged on one route, that is the trigger to revisit OpenTelemetry ([ADR](decisions/2026-11-28-service-metrics-through-cloudwatch-emf.md)).
- **One request.** Every EMF line carries the `requestId` of the request it belongs to, the same id as that request's log lines in both apps. Run the request queries above with `filter requestId = "<requestId>"` to see its metrics lines next to its log lines.
- **One firm.** The API request line carries `orgId`. In Logs Insights, on `/aws/lambda/<project>-<env>-backend`, run: ``filter orgId = '<org uuid>' and ispresent(`http.route`) | stats count() as requests, pct(durationMs, 95) as p95, sum(`http.server.request.errors`) as errors by `http.route` ``. Use it to tell one firm's slowdown from a general one. The backend log group keeps 365 days in prod and 7 in dev (`backend_log_retention_days` in `infra/locals.tf`). Never put `orgId` in a dashboard widget.
- **Cost.** The Logs Insights tables scan log data each time the dashboard refreshes. Keep the default 3-hour range and do not leave auto-refresh on. AWS Budgets `<project>-<env>-telemetry` emails `TF_VAR_alarm_email` at 80 % forecast and 100 % actual of the monthly CloudWatch spend: $8 in dev and $17 in prod (`telemetry_budget_usd` in `infra/locals.tf`).

## Database credentials

The API logs in as one of two runtime users, `folio_runtime_a` and
`folio_runtime_b`. The runtime secret (`<project>-<env>/database-url`) names
the `active` one and holds both passwords. The passwords do not expire and are
not rotated. `migrate-<env>` runs `set-up-runtime-credential.sh` after each
migration with the app-deploy role: when the secret is missing or invalid (a
new or rebuilt project), it gives both users a new password and writes the
secret; otherwise it only checks that the active user logs in. Design:
[`decisions/2026-11-27-static-runtime-database-credentials.md`](decisions/2026-11-27-static-runtime-database-credentials.md).

### Replace the credential

Use it after a suspected leak of the secret. Make the secret invalid, then
deploy:

```bash
aws secretsmanager put-secret-value --secret-id <project>-<env>/database-url --secret-string '{}'
```

Then dispatch `Deploy` with `scope: apps-only` (prod: cut a release). Its
migrate job gives both users new passwords. Running Lambdas keep their cached
password until it changes, then reconnect with the new one within 5 minutes
(`DATABASE_PASSWORD_TTL_MS`).

## Erase a client name from rename history

`portfolio_renames` keeps every earlier name of a portfolio, and the app can only insert and read it (#172). A wrong or erased client name leaves it only through this procedure (#178), run by an operator **on the firm's written instruction**. Design: [`decisions/2026-12-21-portfolio-rename-records.md`](decisions/2026-12-21-portfolio-rename-records.md), D3 and D4. Never grant `folio_app` `UPDATE` or `DELETE` on the table instead.

The script [`shared/neon/scripts/erase-rename-name.sql`](../shared/neon/scripts/erase-rename-name.sql) replaces the name with the fixed marker `[erased]` in `old_name` and `new_name` of every record of **one portfolio** that holds it. That covers the record that set the name and its neighbour, where the same name is the `old_name`. It ignores case, so "john smith" and "John Smith" both go. `id`, `portfolio_id`, `member_id`, `renamed_at` and `seq` do not change. [`test-erase-rename-name.sh`](../shared/neon/scripts/test-erase-rename-name.sh) tests it on a local Postgres with synthetic data. The script runs as the table owner, which is neither superuser nor `BYPASSRLS` there, under forced RLS.

**Never type the name.** Not in the shell, not in psql, not in the erasure record. The script finds the name through a record id and only compares it in SQL.

### Before you start

- The firm's written instruction names the portfolio and the name to erase. Ask for the approximate date of the rename, not for the name again.
- Run it as the table owner (`folio_owner`, `database_owner` in `infra/locals.tf`). Take its direct (not pooled) connection string from the Neon console for the environment's project, and keep it out of shell history. Whether `folio_owner` has `BYPASSRLS` on Neon is to be confirmed by the owner. The script checks it, and every statement filters on the firm id either way.
- Use `psql` from the Postgres major in `.postgres-version`.

### Procedure

1. From the repository root, open an interactive session: `psql "$OWNER_URL"`.
2. Find the record. List the portfolio's records without their names:

   ```sql
   BEGIN;
   SET LOCAL app.org_id = '<firm uuid>';
   SELECT id, renamed_at, seq FROM portfolio_renames
   WHERE org_id = '<firm uuid>' AND portfolio_id = '<portfolio uuid>'
   ORDER BY renamed_at, seq;
   ROLLBACK;
   ```

   Pick the record whose rename **set** the name (use `side=new`), or the first record where the name was the **earlier** name (use `side=old`). Either one erases all the portfolio's copies. Before you run anything, read the chosen record's `renamed_at` and `seq` back to the firm and get their confirmation in writing. The preview in step 4 cannot catch a wrong choice: it shows the same records the update changes.

3. Run the script in the same session. Use `\i`, not `psql -f`: the transaction must stay open for step 4.

   ```
   \set org_id <firm uuid>
   \set record_id <rename record uuid>
   \set side new
   \i shared/neon/scripts/erase-rename-name.sql
   ```

4. The script prints a preview (record ids, `renamed_at`, `seq`, and in which column each holds the name), then the ids it changed. If the two lists match, and the record you chose is in them with the `renamed_at` and `seq` the firm confirmed, type `COMMIT;`. Otherwise type `ROLLBACK;` and stop. After Neon's history window, a wrong commit cannot be undone.

The script changes nothing, and says why, when:

- `app.org_id` is empty, or the record is not in that firm.
- The name is already `[erased]`.
- **The portfolio's current name is the name.** Ask the firm to rename the portfolio in the app first. That rename adds a record whose `old_name` is the name. Then run the script again: one run now erases every copy, including the new record.
- `side` is not `old` or `new`.

It prints a warning when the session role bypasses RLS.

### Record the erasure

Write one entry per erasure with:

- who at the firm asked, and the date of the written instruction
- who ran it, and when (UTC)
- the firm id, the portfolio id and the changed record ids

Never write the name. Keep the entry in a private, access-controlled store outside GitHub. Which store is to be confirmed by the owner. Never use this repository, its issues or its pull requests, because they are public.

### Where the name can remain

- **Neon history: 6 hours.** Neon keeps 6 hours of history (`neon_history_retention_seconds = 21600` in `infra/locals.tf`). The name stays recoverable from it by point-in-time restore for up to 6 hours after the commit. A longer window (#180) lengthens this.
- **Neon's own storage backups: 30 days.** Neon keeps earlier versions of its storage files for 30 days for its own recovery. They are not a restore point you can use or delete ([Neon compliance](https://neon.com/docs/security/compliance), "PII Backup, Retention, and Deletion Policies").
- **Neon branches and snapshots.** Terraform creates none. A branch or snapshot made by hand before the erasure still holds the name. Check the project in the Neon console and delete such copies, or erase the name there too.
- **Sentry.** Error text and request paths can reach Sentry ([`compliance/data-inventory.md`](compliance/data-inventory.md)). A rename's name is in the request body, which is not sent. Sentry's retention is to be confirmed by the owner.
- **Other portfolios of the firm.** The script changes one portfolio. Ask the firm whether the name was used on another portfolio, and run the procedure for each one, with a record id of that portfolio.
- **Logs.** The "Portfolio renamed" log line holds ids only. A rename request that failed validation is logged with its body, so the name can be in a backend log line for up to 365 days in prod ([`compliance/data-inventory.md`](compliance/data-inventory.md)). There is no per-line delete.

## Resend sending domain

Invitation emails carry a single-use secret in the link (#70). Open and click tracking must stay **off** on each environment's sending domain: with click tracking on, Resend rewrites every link through its own redirector, and the secret passes through a third party.

Check it before a release that changes email, and after anyone edits the domain:

- Dashboard: Resend → Domains → the environment's domain → Configuration. Both "Click tracking" and "Open tracking" are off.
- API: `curl -s -H "Authorization: Bearer $RESEND_API_KEY" https://api.resend.com/domains/<domain-id>` and confirm both tracking fields are `false` (field names: confirm against the current Resend API reference).

Resend is listed with the data it receives in [`compliance/subprocessors.md`](compliance/subprocessors.md).

## Changing the Postgres major

`pg_version` forces a new Neon project, and `prevent_destroy` blocks Terraform
from replacing it. A major upgrade therefore **replaces the project through
`destroy.yml`** and loses its data. For prod, take a `pg_dump` first and plan
the restore.

1. In one PR, change `.postgres-version`, the `postgres` image digest in
   `pr-checks.yml`, and the `docker run` image in `apps/api/README.md`.
2. Tear the environment down ([Teardown](#teardown)), dev first.
3. Merge the PR, then bring the environment up again with gates A to C
   ([Neon bring-up order](#neon-bring-up-order)): the new project gets the new
   major, and the deploy migrates it and writes its first credential.

## Security incident

Use this section when someone may have read, changed or lost firm or client data they should not have, or a credential may have leaked. It covers both environments, but dev holds synthetic data only, so only a prod incident can reach real firms. Folio is the firms' processor: the firm decides what to tell its own clients, and Folio tells the firm. This is an operating procedure, not legal advice.

Who leads an incident and who decides to notify is to be confirmed by the owner. Every regulatory timeline below is to be checked with a lawyer.

### Detection

An incident can start from any of these:

- **An alarm** ([Alarms](#alarms)). Errors, throttles or a 5xx spike are usually not a breach, but a spike on one route or one firm can be.
- **Sentry** ([Sentry: new issue in production](#sentry-new-issue-in-production)), for example a `FORBIDDEN` or `NOT_FOUND` storm, or an error that shows another firm's ids.
- **A firm's report.** A member says they saw data that is not theirs, or that something changed without them.
- **A vendor notice** from AWS, Neon, Sentry, Resend or Google ([`compliance/subprocessors.md`](compliance/subprocessors.md)).
- **A leaked secret**: a gitleaks finding, or a key seen somewhere it should not be.

Write down the time you learned of it (UTC) and how. Every later deadline counts from it.

### Triage and severity

Answer three questions first: is it real, is it still happening, and which firms does it touch. Then give it a severity:

- **Sev 1.** Firm or client data was or may have been exposed outside its firm, or a production credential leaked (database owner URL, runtime secret, a Neon API key, an AWS role). Start containment at once.
- **Sev 2.** A control failed but no exposure is known yet, such as a dev credential leak or a failing isolation test on `main`.
- **Sev 3.** A suspicious signal with no failed control.

Raise the severity as soon as new facts call for it. Do not lower it until the evidence supports it.

### Cross-tenant exposure

One firm seeing another firm's data is its own incident type, and always Sev 1. Isolation has two layers: CASL in the API, and forced Postgres RLS on `app.org_id` (`.claude/rules/architecture.md`, "Organization isolation"). An exposure means one of them failed, or a query skipped `org.db`.

1. Find the request. On `/aws/lambda/<project>-<env>-backend`, lines written inside a request carry `requestId`, and `orgId` and `memberId` once the firm is resolved. The logger's per-request lines also carry `userId`, but in prod they exist only for a 4xx or 5xx response. A successful prod request has no per-request line: it leaves its EMF line (`requestId`, `orgId`, the route) and any change lines the service writes, such as "Portfolio renamed" or "Member access changed". Filter on the reporting firm's `orgId` and the time, then follow the `requestId` through both log groups with the query in [Alarms](#alarms).
2. Find the scope. No log holds response bodies, so a leak through a successful response can only be scoped by route, `orgId` and time. List the routes the firm called in the window, find which can return another firm's data, and check the same routes for other firms.
3. Check the guard. Run `apps/api/src/modules/organizations/__tests__/organization.isolation.test.ts` against `TEST_DATABASE_URL` on the deployed commit. It fails for any table without forced RLS. Check whether the route uses `accessibleBy` or `ability.can` and `org.db`.
4. Contain with maintenance mode (below) until the route is fixed or disabled, unless you can show the exposure has stopped.

### Containment

Contain first, then fix. Preserve evidence (next section) before any step that deletes it.

- **Database credential.** Make the runtime secret invalid and redeploy, per [Replace the credential](#replace-the-credential). Until that deploy's migrate job runs, a leaked password still works. To cut it off at once, connect as `folio_owner`, run `ALTER ROLE folio_runtime_a PASSWORD NULL;` and the same for `folio_runtime_b`, then end their open sessions with `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename IN ('folio_runtime_a', 'folio_runtime_b');`. The API is down until the deploy writes new passwords, so turn on maintenance mode first. Whether `folio_owner` may end other roles' sessions on Neon is to be confirmed by the owner.
- **A member's account.** Disable the user and revoke their tokens in Cognito: `aws cognito-idp admin-disable-user` and `aws cognito-idp admin-user-global-sign-out`, with the user pool id and the user's name. Global sign-out revokes the refresh token that the session cookie holds. An ID token already issued stays valid until it expires, up to 60 minutes (`id_token_validity` in `infra/main.tf`).
- **Session secret.** A leaked `SESSION_SECRET` lets someone forge session cookies. It comes from `random_password.session_secret` in `infra/main.tf`, so rotating it means replacing that resource through CI, which signs everyone out. How to run that replacement is to be confirmed by the owner.
- **A GitHub account or token.** Remove the collaborator or revoke the token, end their sessions, review recent workflow runs and dispatches, and rotate the environment secrets those runs could reach (`NEON_API_KEY`, the `TF_VAR_*` secrets).
- **An AWS role.** Revoke the role's active sessions (IAM console → the role → Revoke active sessions). `gha-app-deploy` is in this repo; `gha-plan`, `gha-deploy` and `gha-ecr-push` belong to the org repo (`ahmax99-aws-org`).
- **Neon keys and members.** Revoke any Neon API key that may have leaked, and remove Neon console members who should not have access (Neon console → Organization settings). Create a new project-scoped key and update the environment's `NEON_API_KEY` ([Neon API keys](#neon-api-keys)). Every access path is listed in [`compliance/database-access.md`](compliance/database-access.md). Changing the `folio_owner` password in Neon is the step for a leaked owner URL; confirm the console steps against Neon's docs.
- **Maintenance mode.** Dispatch **Actions → Toggle Maintenance Mode** (`toggle-maintenance.yml`) with the environment and `enabled` checked. It serves the static maintenance page, sets provisioned concurrency to zero and **deletes the WAF**. Deleting the WAF also deletes its log group, so export the WAF logs first.
- **Other secrets.** Rotate a leaked Resend key, Sentry DSN or Google client secret in the vendor's console and its `TF_VAR_*` GitHub secret, then apply.

### Evidence

Log sources and how long each one keeps data in prod (dev in brackets). Export what covers the incident window before it expires, into a private, access-controlled store outside GitHub. Which store is to be confirmed by the owner. Never paste client data or names into this repository, its issues or its pull requests: they are public.

| Source                                                | Keeps                                                                                       | Where it is set                                       |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Backend logs `/aws/lambda/<project>-<env>-backend`    | 365 days (7)                                                                                | `backend_log_retention_days` in `infra/locals.tf`     |
| Frontend logs `/aws/lambda/<project>-<env>-frontend`  | 30 days (7)                                                                                 | `log_retention_days` in `infra/locals.tf`             |
| S3 and CloudFront access logs, in the logs bucket     | 90 days (7)                                                                                 | `s3_logs_expiration_days` in `infra/locals.tf`        |
| WAF logs `aws-waf-logs-<project>-<env>` (`us-east-1`) | 30 days; deleted when maintenance mode is turned on                                         | `infra/modules/waf/main.tf`                           |
| Neon history (point-in-time restore)                  | 6 hours                                                                                     | `neon_history_retention_seconds` in `infra/locals.tf` |
| Sentry events and replays                             | Depends on the plan; to be confirmed by the owner                                           | Sentry organization settings                          |
| CloudTrail                                            | Owned by the org repo (`ahmax99-aws-org`); trail and retention to be confirmed by the owner | Org repo                                              |
| GitHub Actions run logs                               | GitHub's retention for the repository; to be confirmed by the owner                         | Repository settings                                   |

Neon history is the shortest. If the database may have been changed, create a branch at a point before the change within 6 hours, and record its name. Delete it when the review closes.

Keep a timeline as you go: each action, who did it and when (UTC).

### Notification

Who decides to notify, and who sends the notice, is to be confirmed by the owner.

- **Affected firms.** As their processor, tell each affected firm without undue delay once you know their data is involved: what happened, which data, when, what Folio has done, and who to contact. Do not wait for the full review. Each firm's contract may set its own deadline; check it.
- **Regimes to check, each with a lawyer:**
  - FTC Safeguards Rule (GLBA), which covers many of Folio's customers and may require them to report. Timeline to be checked with a lawyer.
  - US state breach notification laws, by the residence of the affected people. Timelines to be checked with a lawyer.
  - GDPR or UK GDPR, if an EU or UK firm has signed: the processor tells the controller without undue delay, and the controller decides on regulator and individual notice. Timelines to be checked with a lawyer.
- **Vendors.** If the incident started at a vendor, ask them for their incident report and keep it with the evidence.

### Post-incident review

Within two weeks of closing (proposed, to be confirmed by the owner), hold a blameless review and record it with the evidence, outside GitHub:

- the timeline, from first signal to closure
- root cause, and which control failed or was missing
- the firms and data involved, and every notice sent with its date
- follow-up work, as issues that hold no client data
- changes needed in this runbook, [`compliance/database-access.md`](compliance/database-access.md) or [`compliance/subprocessors.md`](compliance/subprocessors.md)

## Teardown

`destroy.yml` (**Actions → Destroy Infrastructure → Run workflow**) destroys one
environment completely — including the data a plain `terraform destroy` cannot
touch: S3 object versions, the Cognito user pool and its users, the Secrets
Manager name reservation, and Lambda@Edge replicas. Afterwards a fresh
`terraform apply` succeeds with no manual cleanup.

**The Neon project is deleted.** Its `prevent_destroy` would fail a plain
destroy, so the workflow first removes `module.database` from state
(`destroy-neon-project.sh release`), destroys everything else, then deletes the
project with the Neon CLI (`destroy-neon-project.sh delete`). Every branch
goes with it, the `preview/pr-*` ones included. The next apply creates a fresh
project, and `deploy.yml`'s `migrate-dev`/`migrate-prod` jobs (see
[`deployment-environments.md`](deployment-environments.md#rollback)) rebuild
the schema from `prisma/migrations`.

### Read this first

> ⚠️ **The ECR purge is cross-environment.** The central repos are
> `<project>-backend` and `<project>-frontend` with **no environment segment**,
> so tearing down **dev also deletes prod's images**. Already-running prod
> Lambdas keep serving (Lambda copied the image into its own store at deploy
> time), but **prod re-deploys fail** until the next build pushes a fresh image,
> and new-instance provisioning is no longer guaranteed once Lambda's cache
> evicts. Accepted trade-off — but know it before you dispatch.

Two more consequences worth expecting:

- **`APP_DEPLOY_ROLE_ARN` dangles.** Teardown destroys `module.app_deploy_role`,
  so `deploy.yml`'s deploy jobs fail until someone re-applies Terraform and
  re-captures the output.
- **A prod teardown prompts the required reviewer up to two times** — once each
  for `destroy` and `ecr-purge`. Same behaviour `deploy.yml` already has with
  `apply-prod` plus its two prod deploy jobs; not a bug.

### Preconditions

- The org repo's `gha-ecr-purge` role is applied and `ECR_PURGE_ROLE_ARN` is set
  as a repo-level variable. Without it `ecr-purge` **fails** while the teardown
  itself succeeds, leaving images behind — deliberate, so it can't pass
  unnoticed. Re-dispatch once the variable is set, or purge by hand.
- **Add an organization Neon key as the environment's `NEON_ORG_API_KEY`
  secret.** The environment's `NEON_API_KEY` is project-scoped and cannot
  delete the project. Without it, the last step ("Delete the Neon project")
  fails after everything else is destroyed; add the key and re-dispatch, and
  the delete finds the project by name. Delete the secret and revoke the key
  once the teardown is green.
- `NEON_ORG_ID` is set (repo-level variable).

### Procedure

1. Dispatch **Destroy Infrastructure**, pick the environment, and type the
   confirmation exactly:
   - dev → `destroy dev`
   - prod → `destroy prod`

   The phrase embeds the environment, so a string copied from a dev run cannot
   authorize prod. `preflight` rejects a mismatch in seconds — before any
   credentials are issued and before a prod reviewer is asked to approve.

2. Approve the `prod` environment gate when prompted (prod only).
3. Expect **30–90 minutes**. Most of it is CloudFront disabling-then-deleting and
   Lambda@Edge replicas releasing their functions.
4. The run is green only if **Assert the state is empty** and **Delete the Neon
   project** both pass. The assert fails the job if anything survives in state.

**A failed run after "Release the Neon project" puts the project back in
Terraform state** ("Put the Neon project back in state"), so a later apply
can't create a second one. The project keeps running and billing: re-dispatch
to finish the teardown. If that step failed too, the re-dispatch finds no
project in state, looks it up by name (`<repository>-<environment>`) and
deletes it. Re-dispatch every failed teardown, even one you plan to abandon,
or delete the project in the Neon console.

### When the retry loop exhausts

`terraform-destroy-retry.sh` gives up after 3 attempts (10 minutes apart) and
says so with an `::error::`. The environment is **partially emptied, not
wedged** — destroy writes state as resources go, so simply **re-dispatch** and it
resumes where it stopped. A Lambda@Edge replica can hold its function for up to
90 minutes, which is longer than one run's ~20 minutes of waiting covers, so
expect a re-dispatch (occasionally two) on a teardown that has edge functions.
Two more things to know while retrying:

- The Cognito pool may sit with default configuration between attempts
  (`update-user-pool` resets unspecified attributes). Harmless — the next apply
  restores it if you abandon the teardown.
- Log delivery can refill the `logs` bucket between the purge and the bucket
  delete, producing `BucketNotEmpty`. Re-dispatching re-runs the purge first,
  which is why emptying is a workflow step rather than a one-shot manual action.

### What survives

The Route53 **hosted zone** (org-owned — only the records go), the central ECR
**repositories** (only the images inside them are purged), `infra/bootstrap/`,
and the state bucket. The state object is left present and holding an empty
state, which is exactly what makes the next `terraform apply` clean.

The environment's project-scoped `NEON_API_KEY` and `NEON_PROJECT_ID` do
**not** survive: they die with the project. Before the next apply, put an
organization key in that environment's `NEON_API_KEY`. Afterwards, swap in a
new project-scoped key and the new `neon_project_id`, exactly as in D5 / P4.
For dev, update `dev-preview` too.
