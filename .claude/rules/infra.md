# Infrastructure (Terraform)

Repo-specific Terraform conventions and the local quality gates. The **`terraform-skill`** plugin (antonbabenko) provides generic Terraform/OpenTofu best practice — module design, testing, state ops, debugging. On repo-specific matters (layout, environments, pipeline), **this file wins**; on generic HCL style and patterns, follow the skill. See **Deployment topology** below before changing what the infrastructure _is_.

For provider/module facts (resource arguments, module inputs, latest versions), query the **`terraform` MCP server** (`hashicorp/terraform-mcp-server` via Docker, registered in `.mcp.json`) instead of relying on memory — it reads the Terraform Registry directly.

## Deployment topology

CloudFront in front of an S3 static origin, the TanStack Start BFF Lambda and the Elysia Lambda Function URL, with Cognito for identity and Neon for data:

- [Edge request path](../../docs/diagrams/edge-request-path.html) — DNS through the four CloudFront cache behaviors to each origin, and the SigV4/IAM guard on the Function URL.
- [MVP topology](../../docs/diagrams/aws-mvp-topology.html) — the same shape plus the image-delivery pipeline and the blue/green alias shift.
- [Authentication and authorization](../../docs/diagrams/auth-system-flow.html) — the auth lifecycle across those same components.

Invariants:

- **Application-layer auth.** The TanStack Start BFF decides which routes require login — don't push Cognito to the edge for the whole site.
- **Cache-behavior order is a security boundary.** CloudFront takes the first matching pattern, so a broader pattern placed earlier silently bypasses a stricter one below it. `/assets/*` and `/static/*` cache hard; `/api/*` and `/auth/*` must not cache, and must forward auth headers and cookies.
- **The Function URL is reachable only from CloudFront.** `AWS_IAM` auth plus SigV4 signing at the edge; an unsigned caller gets 403. Never relax it to `NONE`.
- **Tokens never reach the browser.** HttpOnly cookies only, never `localStorage`; JWT verification happens in the Elysia backend, not at the edge.

## Layout

- `infra/` — the single root module. `main.tf` wires the reusable modules (CloudFront, Cognito, Lambda, S3, CodeDeploy, WAF, Route53/ACM, Secrets Manager, github-oidc-role). Account-level plumbing — the GitHub OIDC **providers**, the account-level roles (admin `gha-deploy`, read-only `gha-plan`, `gha-ecr-push`), the central ECR registry, DNS zones and delegation — is owned by the separate org repo (`ahmax99-aws-org`), not this one; don't reintroduce those. The **exception** is the app-specific role that GitHub Actions assume, `gha-app-deploy`: this repo's `modules/github-oidc-role` creates it (consuming the org OIDC provider via a `data` lookup, with an inline policy scoped to the exact app resource ARNs this Terraform manages), because its permissions derive entirely from resources this repo owns. The module matches the OIDC `sub` claim exactly unless the subject contains a `*`.
- `infra/modules/<name>/` — reusable modules. `main.tf` + `variables.tf` + `outputs.tf` + `versions.tf` are the standard four; add `locals.tf`, `data.tf`, or `providers.tf` only when a module actually needs one — and when it does, that block type gets its own dedicated file, never inlined in `main.tf`. Every module in this repo already follows this: `locals` blocks live in `locals.tf` (`modules/cloudfront`, `modules/lambda-edge`, `modules/monitoring`), `data` sources live in `data.tf` (`modules/lambda-edge`) — none inline either in any module's `main.tf`. This mirrors the root module's own `locals.tf`; `main.tf` stays reserved for `resource`/`module` blocks. `modules/database` owns the environment's Neon project (Postgres major from the repo-root `.postgres-version`); the runtime database secret's value is written once by `deploy.yml`'s migrate job, never by Terraform. A per-module `README.md` is **not** a repo convention — no module has one today, and this isn't the place to invent that mandate.
- **Environments are config, not directories.** One root module, switched by `-backend-config=backends/<env>.hcl`. Never create per-environment directory trees.
- **Per-environment values: `vars/*.tfvars` vs `locals.env_config`.** These are two different mechanisms for two different kinds of value, and CI only wires up the first:
  - `variable` + `vars/<env>.tfvars` (local-only) / `TF_VAR_*` (CI — see below) is for values that are **externally supplied per environment**: secrets, external resource identifiers (Neon organization ID, Google OAuth client, Resend key, Sentry DSN), operator-facing contact info. These can't be derived from `var.environment` alone — a human has to provide them.
  - `infra/locals.tf`'s `env_config` map, keyed on `var.environment`, is for **internal, code-owned policy** that legitimately differs dev vs prod but needs no operator input — log retention, concurrency limits, deployment strategy, alarm toggles (see `local.env` / `local.env_config`). Put a new per-environment value here, not in a new `variable`, unless it's the externally-supplied kind above.
  - **CI never passes `-var-file`** — `terraform-plan.yml` / `deploy.yml`'s `apply-dev`/`apply-prod` jobs call `terraform plan`/`apply` with no `-var-file` flag at all; every CI-supplied variable comes from a `TF_VAR_*` line in that workflow's (or job's) own `env:` block, which only covers the externally-supplied list. Adding a new `variable` for an internal policy value means also adding a `TF_VAR_*` line to every calling workflow and both GitHub environments' UI — real added surface for a value that didn't need to be operator-configurable.
- `infra/bootstrap/` — separate root module that creates the state bucket. It has its own state; don't entangle it with the main root.

## State

- S3 backend (`backends/dev.hcl` / `backends/prod.hcl`), `encrypt = true`, **S3-native locking via `use_lockfile`** — there is no DynamoDB lock table; don't add one.
- Never run `terraform state` mutations, `import`, or `apply` locally against dev/prod without the user explicitly asking. Plans are fine; state changes go through CI.

## Conventions

- Pin versions: providers in each module's `versions.tf`, Terraform version in the repo-root `.terraform-version` — the single pin read by tenv locally and by `.github/actions/setup-terraform` in CI.
- Every `variable` has `type` and `description`; add `validation` blocks where a bad value would only surface at apply time.
- **No `default` on `variable` blocks.** Every value must be supplied explicitly via `vars/*.tfvars` / `TF_VAR_*`, including an explicit empty string for an environment that doesn't use it. A default lets an unset value silently fall through instead of showing up in the plan/tfvars as a deliberate choice.
- No secret values in `vars/*.tfvars` (they're gitignored, but plain text on disk). Secrets live in AWS Secrets Manager and are referenced by ARN/name; the apps load them at runtime.
- Stateful or hard-to-recreate resources (Cognito user pool, S3 buckets with data, Route53 zone, the Neon project in `modules/database`) deserve `lifecycle { prevent_destroy = true }` or an explicit comment on why not. The Neon project leaves Terraform only through `destroy.yml`.
- Trivy findings are suppressed only in `infra/.trivyignore`, one ID per line **with a justification comment** (see AVD-AWS-0132 there for the pattern).
- tflint config is `infra/.tflint.hcl` (terraform preset `recommended` + AWS ruleset). Fix findings rather than inline-disabling them; if a rule is genuinely wrong for this repo, disable it in `.tflint.hcl` with a comment.

## Design conventions

Practices this repo holds new/changed HCL to, beyond what tflint/trivy catch mechanically. These apply to _new_ additions in a diff — they are not a mandate to refactor the module's existing, already-legitimate `depends_on`/`lifecycle`/`data` usages.

- **Implicit dependencies over `depends_on`.** Order operations by referencing another resource's or module's attribute (`module.lambda.function_arn`) so Terraform infers the dependency from the graph. Add `depends_on` only for a dependency Terraform genuinely can't infer from any attribute reference (e.g. an IAM policy that must exist before a resource relies on it at runtime without referencing it in HCL). A new `depends_on` that duplicates an already-inferrable reference is the smell to flag, not the existing ones in `modules/s3`, `modules/lambda`, `modules/cognito`.
- **No module-level `depends_on`; modules communicate via inputs/outputs.** Wire `module.X.output` into `module.Y`'s input in the root `main.tf` rather than reaching across modules with a `data` source or a module-level `depends_on`.
- **Module outputs are a public API — export only what a caller consumes.** Don't add an `outputs.tf` attribute nobody in root `main.tf` reads.
- **Small, single-responsibility modules.** One concern per `modules/<name>/`, mirroring the existing split (`acm`, `waf`, `cognito`, …) — don't grow a mega-module that owns unrelated concerns.
- **Small module interfaces.** Expose only the `variable`s a module actually reads; don't pass through an input it never uses.
- **No hardcoded environment-specific literals.** Region, account ID, domain, environment name, and ARNs come from `var.*` / `vars/*.tfvars` / `local.*` or a `data` source — never a literal in a resource block. This generalizes the existing secrets rule to all environment-specific values.
- **`locals` for repeated expressions.** Factor a value used more than once into `locals.tf` — see `local.name_prefix = "${var.project_name}-${var.environment}"` and the derived bucket-name locals in `infra/locals.tf` as the pattern to follow.
- **Prefer already-managed resources/outputs over re-reading via `data`.** If this root module already creates a resource, reference its attribute or a module output instead of a `data` source that re-reads it. This does **not** apply to legitimately external state this config doesn't manage — the externally-owned Route53 zone, `aws_caller_identity`, `aws_region`, a conditionally pre-existing OIDC provider, and `archive_file` build-time zips are all correct, expected `data` source usage.
- **`lifecycle` blocks are justified exceptions, not defaults.** Any `ignore_changes` / `create_before_destroy` / `prevent_destroy` needs a reason — a comment, or an obvious one like `prevent_destroy` on a data-bearing bucket. This extends the existing stateful-resource `prevent_destroy` rule to all `lifecycle` meta-arguments.
- **Consistent `<project>-<environment>-<resource>` naming.** Derive resource names/identifiers from `local.name_prefix` (e.g. `"${local.name_prefix}-backend"`) rather than hand-writing a name that breaks the pattern.

## Local gates (mirror of CI)

Run these when a change touches `infra/**` — they are the same checks `terraform-plan.yml` runs on the PR, minus the plan itself:

```bash
terraform -chdir=infra fmt -check -recursive
tflint --chdir=infra --init          # first run / after ruleset changes
tflint --chdir=infra --recursive --format compact --minimum-failure-severity=error
terraform -chdir=infra validate      # needs init; use `terraform -chdir=infra init -backend=false` if .terraform/ is missing
trivy config infra --ignorefile infra/.trivyignore --severity CRITICAL,HIGH   # only if trivy is installed; CI enforces it either way (security.yml)
```

`terraform fmt` (writing mode) also runs automatically on staged HCL via the `.vite-hooks` pre-commit hook (`vp staged`).

## Pipeline (what a merge actually does)

- **PR touching `infra/**`** → `terraform-plan.yml`: fmt-check → tflint → validate → `plan` against **dev**, posted as a PR comment. Read that plan output in the PR before approving — it is the review artifact.
- **Merge to `main`** → `deploy.yml`'s `apply-dev` job applies **dev** (gated on `infra/**` having changed; ordinary same-workflow `needs:` — not a separate workflow — is what makes the app deploy jobs wait for it).
- **`v*` tag** → `deploy.yml`'s `apply-prod` job applies **prod**, gated by the `prod` GitHub environment (required reviewer).
- Auth is GitHub OIDC role assumption against org-provided roles — no static AWS keys; don't introduce any. Three privilege tiers: `TF_PLAN_ROLE_ARN` (read-only `gha-plan`, PR plans; runs `-lock=false`), `TF_APPLY_ROLE_ARN` (admin `gha-deploy`, `terraform apply`), `APP_DEPLOY_ROLE_ARN` (scoped `gha-app-deploy`, `deploy.yml` app deploys).

## Teardown

- `destroy.yml` is the only path that destroys an environment. It is **dispatch-only** — no `push`, tag, or `schedule` trigger — and gated on a typed `confirm` of `destroy <environment>`; prod additionally passes the `prod` environment's required reviewer. There is no local `terraform destroy` (the State rule above).
- It shares the `terraform-state-<env>` concurrency group with `deploy.yml`'s `apply-dev`/`apply-prod` and `toggle-maintenance.yml`, so a teardown can never interleave with an apply.
- **Emptying S3, flipping Cognito `deletion_protection`, force-deleting the database secret, and releasing and deleting the Neon project (`destroy-neon-project.sh release|delete`, with the teardown-only `NEON_ORG_API_KEY`) live in the workflow, never in the HCL.** A normal `terraform apply` must stay incapable of deleting data: no `force_destroy`, no relaxed `cognito_deletion_protection`, no shortened `recovery_window_days`. `destroy.yml` is the only thing that may reach past those guards, and the shell doing it lives in `.github/scripts/destroy-*.sh`.
- `infra/bootstrap/` and the state bucket are out of scope — separate state, separate lifecycle. Teardown leaves the state object present and empty, which is what makes a re-apply clean.
- Purging the shared ECR images needs the org repo's `gha-ecr-purge` role (`vars.ECR_PURGE_ROLE_ARN`), whose OIDC `subject_claims` accept only environment-scoped subs. Operator procedure — preconditions, the exact confirm strings, the cross-environment ECR consequence — is in `docs/runbook.md`, not here.
