---
description: Claude Code multi-agent harness — slash commands, hooks, and design principles
globs:
  - '.claude/**'
---

# Claude Code Harness

Multi-agent harness inspired by the generator/evaluator pattern. Slash commands implement specialized agent roles, and a spec → plan → implement → review flow supports spec-driven development.

## Workflow Commands (use in order for a feature)

- **Phase 0 — `superpowers:brainstorming`** _(optional; a plugin skill, not a project command)_: shape a fuzzy idea into an agreed design before `/spec` captures it. Skip it when the requirement is already clear. It is the pipeline's first phase in `docs/ai-driven-development.md`; details in the plugin list below.
- `/spec <description>` — Spec agent: captures the _what & why_ (problem, requirements, acceptance criteria, non-goals) of a feature and writes it to `docs/specs/<YYYY-MM-DD-slug>.md`. The upstream artifact. Runs on **Opus**.
- **Accounting domain review** — inside `/spec`: when the feature touches accounting, the `accounting-domain-expert` agent reviews the spec and its acceptance criteria and policy questions are folded in. It works on requirements only, never on code; `/qa`'s acceptance-criteria check is what holds the code to its criteria. Dispatch it directly for policy questions (writes `Status: Proposed` ADRs to `docs/decisions/`) or hand-computed worked examples (`docs/domain/examples/`).
- `/plan <task | path/to/spec.md>` — Planner agent: expands a task or a spec into a detailed implementation plan with ordered steps and acceptance criteria. Writes to `.claude/plans/<YYYY-MM-DD-slug>.md` and records it in the `.claude/plans/.current` pointer file. Use `/plan list` to view all plans and `/plan switch <prefix>` to repoint `.current`. Runs on **Opus**.
- `/implement [context]` — Generator agent: implements the current plan step by step, test-first for logic steps (failing Vitest tests before code), self-checking `bun run check` + `bun run test` after each step, plus the conditional gates keyed on what the step touched — the Terraform gates from `.claude/rules/infra.md` for `infra/**`, `react-doctor --scope changed` for React, `/db-check` when the Prisma schema changed, `/design-review` for UI-visible changes. It then runs the step's **Verify:** command (falling back to `playwright` for UI behaviour) before checking off any acceptance criterion. Runs on **Sonnet**.
- `/qa [scope]` — QA orchestrator: runs the deterministic gates, then spawns the reviewers in parallel (security, correctness, acceptance-criteria — plus infra when the diff touches `infra/**`, plus cicd when it touches `.github/**`) and synthesizes a scored verdict against the plan's acceptance criteria. Runs on **Sonnet**, as do all of its spawned reviewer subagents.

## Unattended loop (optional)

- `/run-backlog [issue-number]` — manual trigger for the `backlog-runner` loop (`.claude/skills/backlog-runner/`, built with `loop-maker`): discovers `ready-for-agent` GitHub issues and orchestrates the same `/spec → /plan → /implement → /qa` commands above, advancing each issue one phase at a time and pausing at human gates (after spec, after plan, before merge). Gate and budget specifics live in `.claude/skills/backlog-runner/HUMAN-GATES.md`, not here.

## Product loop (optional, upstream of the backlog)

- `/run-sprint` — manual trigger for the `sprint-runner` loop (`.claude/skills/sprint-runner/`, built with `loop-maker`'s conventions): plans a sprint from `docs/product/roadmap.md` with the `product-manager` agent, turns the human-approved plan into `ready-for-agent` issues for `backlog-runner`, posts standups, and closes the sprint with a review and retro. One phase per run; gates and budget in `.claude/skills/sprint-runner/HUMAN-GATES.md`. Put it on a cadence with `/loop 24h /run-sprint`.
- `product-manager` agent — PM / Product Owner / Scrum Master. Dispatch it directly for a problem brief (`docs/product/briefs/`), RICE prioritisation, or a proposed roadmap; `sprint-runner` dispatches it for sprint plans, standups and reviews. It never edits the roadmap unattended and never writes to GitHub.

## Quality Commands

- `/review [files]` — Code-review orchestrator: spawns the security and correctness reviewers (no plan needed). Works on the current branch vs `origin/main`.
- `/pre-commit` — Quick quality gate: oxc (lint + format) + types + a security eyeball before committing.
- `/design-review` — Design-quality review of UI changes: impeccable critique + audit driven through Playwright, reported as Blockers/High/Medium/Nitpicks. Complements `/qa` (which covers code correctness) for any UI-touching branch.
- `/db-check` — Database migration safety: reviews Prisma schema changes for data loss, performance, compatibility, and authz/soft-delete risks.
- `compliance-risk-officer` agent — advisory Compliance & Risk: spawned by `/spec` for data-handling features (compliance acceptance criteria, risks, owner decisions). Dispatch it directly to maintain the risk register, SOC 2 / SOC 1 control matrix with evidence, data inventory and subprocessor list under `docs/compliance/`, draft security-questionnaire answers, run a release-readiness check before a `v*` tag, or brief on a regulation. Reads code and infra only as evidence; never edits them; risk acceptance and legal calls stay human.
- `product-designer` agent — designs and critiques in Penpot through the Penpot MCP server (`penpot` in `.mcp.json`). `/spec` spawns it in Design mode for UI features (board links go in the spec's `## Design` section), `/implement` in Handoff mode before building from those boards, and `/design-review` in Critique mode (compares screenshots of the changed routes with the intended boards and flags drift; read-only, it writes nothing to the Penpot file). The Penpot file URL lives in `apps/web/DESIGN.md` under `## Penpot`. Never edits app code.
- `ux-researcher` agent — pairs with `/design-review`, which spawns it for a task-based usability walkthrough of the changed routes (persona tasks run in a real browser, Nielsen severities merged into the report as `[Usability]` findings). Dispatch it directly to write research plans and interview/usability-test guides, synthesise notes into insights, or maintain personas and journey maps under `docs/research/` (raw notes in the gitignored `docs/research/raw/`).
- `/delete-comment <path>` — project skill (`.claude/skills/delete-comment/`): sorts the comments in one area into tautology, excuse, stale and decision record, removes them, and tightens `lint/comment-baseline.json`. Run it on one feature or module at a time.
- `/doctor` — React health triage via the `react-doctor` skill (`.claude/skills/react-doctor/`): scans React code for security, performance, correctness, a11y, and architecture issues (0–100 score) and runs the canonical scan → triage → fix → validate loop. The quick form — `bunx react-doctor@latest --verbose --scope changed` — is also a per-step gate in `/implement` and a Phase 1 gate in `/qa` + `/review` + `/pre-commit` for React-touching diffs. CI mirrors it in `react-doctor.yml` (new errors fail the PR).

The **Phase 1 deterministic gates** shared by `/qa` and `/review` (`/pre-commit` runs only `bun run check`, `react-doctor` and the Terraform gates): `bun run check` (oxfmt + oxlint + tsrs type check), `bun run test`, `react-doctor --scope changed`, and — when the diff touches `.github/**` — `actionlint` (a failure is a gate FAIL) plus `zizmor` (findings are advisory input for the `cicd-reviewer`, never a gate on their own).

## Reviewer subagents (`.claude/agents/`)

- `security-reviewer` — Cognito `auth: true` enforcement, CASL authorization, Zod-at-the-boundary, the BFF rule, secrets, S3 scoping. Emits **Security**.
- `correctness-reviewer` — neverthrow `Result` flow, `AppError` usage, layer boundaries, Prisma queries/transactions, type safety, code quality. Emits **Correctness**, **Architecture**, **Code quality**.
- `acceptance-criteria-reviewer` — walks the plan's acceptance criteria against the diff. Emits **Acceptance criteria**. (`/qa` only — it needs a plan.)
- `infra-reviewer` — Terraform/HCL diffs: IAM least privilege, public exposure, state safety, destructive-change risk, module conventions. Emits **Infrastructure**. (Spawned by `/qa` and `/review` only when the diff touches `infra/**`.)
- `cicd-reviewer` — GitHub Actions / CI-CD diffs: least-privilege `GITHUB_TOKEN`, action SHA-pinning, expression injection, fork-safety, OIDC usage, concurrency/timeout hygiene, deploy-pipeline invariants, DORA-metric impact. Emits **CI/CD**. (Spawned by `/qa` and `/review` only when the diff touches `.github/**`.) It doubles as a standalone **DevOps engineer** agent — dispatch it directly to audit, improve, or author workflows and DORA instrumentation.

- `ai-eval-engineer` — AI quality for diffs touching prompts, model tiers, the proposal schema, retrieval or `evals/**`: requires baseline-vs-candidate eval evidence and enforces the per-category recall gate. Emits **AI quality**. (Spawned by `/qa` and `/review` only when the diff touches AI files — the path pattern lives in those commands.) Also spawned by `/spec` in eval-design mode for AI features, and dispatchable directly to curate the golden set (`evals/`) or write calibration and spend reports (`docs/evals/reports/`).

So `/qa` produces five scores from three reviewers (plus Infrastructure, CI/CD and/or AI quality when the diff touches `infra/**`, `.github/**` or AI files); `/review` produces four (it drops acceptance-criteria; same conditional additions).

## Hooks (automatic)

- Edited/written files are auto-formatted with **`vp check --fix`** (oxfmt + oxlint; `auto-format.sh`, PostToolUse).
- `.env` files and other secret-bearing files are protected from reads/edits (`protect-env.sh`); secret literals are blocked from being written.
- Destructive and secret-exfiltrating shell commands are blocked (`protect-destructive.sh`, `protect-bash.sh`).
- On session start, branch + active plan + recent commits are surfaced (`session-start.sh`).
- On stop, a TypeScript check gates the turn from ending with type errors (`stop-typecheck.sh`).
- When `graphify-out/graph.json` exists, two **inline** `PreToolUse` hooks (defined in `settings.json` itself, not as scripts) inject a reminder to run `graphify` first before any `grep`/`find`-style Bash call and before any source-file `Read`/`Glob`. Run `graphify` first for questions about this codebase; go straight to the file when you already know which one you need, or when it is outside this repo. Pass the same rule into subagent prompts that explore the code.

## Design Principles

- Generator and evaluator are separate agents — self-evaluation is unreliable.
- Plans and specs use acceptance criteria — "works correctly" is not testable; "returns 403 when a non-author calls PUT /posts/:id" is.
- File-based inter-agent communication — specs live in `docs/specs/`, plans in `.claude/plans/` (active one named in `.current`), read by the other commands.
- Evaluators are calibrated for skepticism — leniency bias is counteracted with explicit grading anchors.
- Engineering principles live in `.claude/rules/principles.md` (clean code + _A Philosophy of Software Design_); tech-stack docs win on conflict.

## Project commands vs plugin skills

The `.claude/commands/` files are **project-specific orchestrators** — they encode this codebase's conventions (Elysia plugin/controller/service triad, neverthrow `ResultAsync`, Zod at the boundary in `@shared/config`, CASL, the BFF boundary) and delegate to subagents in `.claude/agents/`. Use them when working on this repo.

The enabled plugins (`.claude/settings.json`) are **generic workflows** independent of this codebase. They handle the meta-work _around_ implementation and slot into the same pipeline. Rule of thumb: plugins decide _what to build and in what order_; project commands build it _correctly in this codebase_.

Where each plugin fits the spec → plan → implement → review → ship flow:

- **`superpowers:brainstorming`** — shape a fuzzy idea into an agreed design _before_ `/spec` captures it. One question at a time, 2–3 approaches with trade-offs.
- **`superpowers:writing-plans`** / **`superpowers:executing-plans`** — the generic small-verifiable-steps discipline the project `planner` builds on (behind `/plan`), and its counterpart's review-checkpoint discipline (behind `/implement`). The project commands own the actual flow; reach for these directly only when working a plan outside `/plan` + `/implement`.
- **`feature-dev`** (command + `code-explorer` / `code-architect` agents) — trace how an existing feature works and produce an architecture blueprint before planning a change. Feeds a sharper `/spec`/`/plan`.
- **`impeccable`** — design fluency during `/implement` and review: `/impeccable init` writes per-app `PRODUCT.md`/`DESIGN.md`, `craft`/`shape` build UI, `critique`/`audit`/`polish` review it (45 deterministic anti-pattern rules). The project `app-design` skill (`.claude/skills/app-design/`) wires impeccable + the `shadcn` skill + this repo's component conventions together and sets precedence between them; `/design-review` is the project wrapper that drives `critique` + `audit` through a real browser for a UI-touching branch.
- **`logo-design`** (plugin, marketplace `logo-design-skill` in `settings.json`, pinned to a reviewed commit) — designs, critiques and exports brand marks: Folio's logo, favicon, app icon and lockups. It builds SVGs, tests them at 16 px and in one colour, and exports icon sets with its own Python 3 scripts. The `app-design` skill sets where its output goes. Its reference library holds real companies' trademarks: study only, never copy or ship them.
- **`penpot`** (MCP, `.mcp.json`) — Penpot's hosted MCP server (`https://design.penpot.app/mcp/stream`), used through the `product-designer` agent. The URL reads your key from `PENPOT_MCP_KEY` (Penpot → Your account → Integrations), so export it in your shell before starting Claude Code and never commit it. The server acts only on the Penpot file open in a browser tab with its plugin connected (**File → MCP Server → Connect**).
- **`shadcn`** (MCP, `.mcp.json`) — the shadcn registry server (`bunx shadcn@latest mcp`): view a registry component's source and examples before building or designing it, so Penpot components and new code match shadcn's anatomy. Search and add commands need an `apps/web/components.json`, which the repo doesn't have yet; don't create it with `shadcn init`, which rewrites `globals.css` over the token files.
- **`superpowers:using-git-worktrees`** — isolate feature work in a worktree during `/implement`. Also invoked by the `backlog-runner` loop's step 0 to give each queued issue its own isolated worktree instead of switching branches in one shared directory.
- **`superpowers:test-driven-development`** — the red → green → refactor loop `/implement` runs for every step whose plan lists **Tests first:** (Vitest via `bun run test`).
- **`superpowers:systematic-debugging`** — root-cause loop when `/implement` hits a bug, instead of guess-and-patch.
- **`playwright`** (plugin) — drive a real browser to verify UI / E2E flows. Vitest covers unit and integration tests; Playwright stays the UI check, so browser-level checks are the primary frontend verification. It is registered as a **plugin only** — don't re-add it to `.mcp.json`, which loads a second, duplicate browser toolset. Use its bundled Chromium; never attempt `npx/bunx playwright install chrome` or a `chrome`/`msedge` channel, which need a system browser install that isn't available in sandboxed agent environments. If Chromium itself is missing, install it with `npx playwright install chromium`, not a system channel.
- **`graphify`** (MCP, `.mcp.json`) — the codebase knowledge graph, and the _first_ step of any exploration during `/implement`: the two `PreToolUse` hooks above remind you if you grep or read source before querying it. `graphify query "<question>"` returns a scoped subgraph; `path` / `explain` for relationships and concepts; `graphify update .` after modifying code. Full usage rules in `CLAUDE.md` ("Codebase graph").
- **`superpowers:verification-before-completion`** — no "it's done" claims without running the command and showing output. Gates the same turn the Stop type-check hook does.
- **`code-simplifier`** (agent, `code-simplifier:code-simplifier`) — dispatch it to simplify a working diff for clarity (no behavior change) after `/implement`, before `/qa`. Prefer the agent over the built-in `simplify` skill: it runs in its own context, so a cleanup pass doesn't consume the implement session's window. Both are quality-only — finding bugs is `/qa`'s job, not theirs.
- **`react-doctor`** (project skill, `.claude/skills/react-doctor/`) — deterministic React scanner complementing the reviewer subagents: they judge against this repo's conventions; it catches framework-level React mistakes (hooks misuse, derived state, a11y, bundle size) with exact rules. Regression-check after React changes; `/doctor` for a full triage pass.
- **`modern-web-guidance`** (vendored skill, `.agents/skills/modern-web-guidance/`, symlinked into `.claude/skills/`) — Google Chrome's hand-written guides for modern HTML/CSS/JS, searched through its CLI. The lowest design layer: it never overrides shadcn components. The `app-design` skill owns its precedence, the pinned CLI version and the telemetry opt-out.
- **`feature-dev:code-reviewer`**, **`superpowers:requesting-code-review`** / **`receiving-code-review`** — general review passes that complement the project's `/qa` + `/review` reviewers.
- **`superpowers:finishing-a-development-branch`** — structured merge / PR / cleanup once QA is green.
- **`context7`** (MCP) — fetch _current_ docs for any library (Elysia, TanStack Start/Router, Vite, Prisma, CASL, Zod, Tailwind) instead of relying on the training cutoff. Use anytime; especially before applying an unfamiliar API.
- **TanStack docs** (`@tanstack/cli`, no install, no sign-in) — search the official TanStack docs with `bunx @tanstack/cli search-docs "<query>" --library start` (`--library` also takes `router`, `query`, `form`, …; `--json` for script-readable output) and fetch a whole page with `bunx @tanstack/cli doc <library> <path>` (e.g. `doc start framework/react/guide/server-functions`). Prefer it over `context7` for TanStack questions; use `context7` for every other library. The CLI sends anonymous usage telemetry by default, so prefix commands with `TANSTACK_CLI_TELEMETRY_DISABLED=1`. TanStack's hosted MCP server (`tanstack.com/api/mcp`) is not registered: it serves only an `npm_stats` tool.
- **`claude-md-management`** (`/revise-claude-md`, `claude-md-improver`) and **`skill-creator`** / **`superpowers:writing-skills`** — harness maintenance: keep `CLAUDE.md` and the rule files accurate as conventions evolve, and author or revise the project skills in `.claude/skills/`. Re-audit this list against `settings.json` + `.mcp.json` whenever either changes — an enabled plugin that isn't placed in this list is a plugin nobody reaches for.
- **`terraform-skill`** (antonbabenko) — generic Terraform/OpenTofu best practice: module design, native `terraform test`, state ops, CI/CD and scan patterns. Triggers automatically on Terraform/HCL work. Repo-specific conventions and the local gates live in `.claude/rules/infra.md`, which wins on conflict; the `infra-reviewer` subagent covers review.
- **`terraform`** (MCP, `.mcp.json`) — HashiCorp's terraform-mcp-server (Docker): authoritative Terraform Registry lookups — provider resource/data-source schemas, module inputs, versions. Use it before writing HCL against an unfamiliar resource, the way `context7` is used for app libraries.
- **`deploy-on-aws`** (MCP: `awsknowledge` / `awsiac` / `awspricing`) — AWS documentation search, IaC validation helpers, and pricing lookups. Use it for AWS service questions any time, and for cost estimates at `/spec` / `/plan` time on cost-shaped work — not only during `/implement`. Its `aws-architecture-diagram` skill is in scope for regenerating the diagrams under `docs/diagrams/`; the `deploy` / `elastic-beanstalk` skills are not (this repo's deployment is already defined in `infra/`).

For the full developer-facing walkthrough of this flow, see `docs/ai-driven-development.md`.
