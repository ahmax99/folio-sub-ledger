# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

> **Doc map:** human setup/onboarding lives in the `README.md` files (per package); Claude's rules and patterns live here and in `.claude/rules/`. The source of truth for runnable scripts is each `package.json`.

@.claude/rules/architecture.md
@.claude/rules/conventions.md
@.claude/rules/principles.md

## Commands

Full script list is in each `package.json`. Run from the repo root unless noted. Vite+ (`vite-plus`, the project-local `vp` CLI) is the toolchain; Bun stays the package manager and runtime. `vp run` orders packages by their `workspace:` deps, so `vp run -t api#build` builds its `@shared/*` deps first. The `@shared/*` builds (`vp pack`) and each app's `test` are tasks in the package's `vite.config.ts`: the builds are cached by Vite Task, and `test` builds the `@shared/*` deps first (`dependsOn`). Non-obvious ones:

```bash
bunx vp run api#dev                      # run one app (swap for web)
bunx vp run @shared/neon#build           # build one package
bun run check                            # vp check: oxfmt + oxlint + tsrs type check (no writes)
bun run test                             # Vitest across workspaces (api needs TEST_DATABASE_URL)
```

**Database** (`@shared/neon`, requires `DATABASE_URL`; full list in its `package.json`):

```bash
bunx vp run @shared/neon#db:generate      # prisma generate — also the first step of neon's build
cd shared/neon && bun --bun prisma migrate dev --name <name>   # interactive
```

Tests run with **Vitest** via `bun run test`. `apps/api` integration tests need `TEST_DATABASE_URL`, a dedicated Postgres database that is never the dev database (setup in `apps/api/README.md`). The `PR Checks` workflow runs the tests with coverage on every PR, then the SonarQube scan. CI also runs dependency security audits (`bun audit` + SBOM/Grype), secret scanning (gitleaks), and React Doctor. `PR Checks` also runs `bun run check` (format, lint and type check), which also runs locally in the `.vite-hooks` hooks, `/pre-commit` and the per-step gates in `/implement`.

### Tooling notes

- **oxlint + oxfmt** (the oxc toolchain bundled in Vite+, not ESLint/Prettier/Biome) is the linter+formatter, run through `vp check`, which also type-checks with tsrs (`lint.options.typeCheck`; there is no separate `tsc --noEmit`). `bun run check` passes `--continue-on-error`, so one run reports format, lint and type errors together. Config is the `lint`/`fmt` blocks of the root `vite.config.ts`: single quotes, no semicolons, 2-space indent, 80 cols, no trailing commas. `typescript/no-explicit-any`, `eslint/func-style` (`const` arrow functions, no `function` declarations) `folio/padding-before-return` (a blank line before `return`) and `folio/no-new-comments` (no more comments than `lint/comment-baseline.json` allows) are **errors**. So are the type-aware `typescript/no-unsafe-*` rules (no `any` leaking in from libraries), `no-non-null-assertion`, `no-misused-promises` and `switch-exhaustiveness-check`; all but the last are off in tests and `.js` files. Rules that neither oxlint nor oxfmt offers live in the local JS plugin `lint/folio-plugin.js` (oxlint `jsPlugins`, alpha). Imports are auto-organized (`oxfmt`'s `sortImports`); Tailwind classes are auto-sorted (`sortTailwindcss`).
- Git hooks live in **`.vite-hooks/`** and run through the Vite+ dispatcher (`vp config`, installed via the `prepare` script). Pre-commit runs `vp staged` (the root config's `staged` block): `vp check --fix` on staged TS/JS/YAML/MD/JSON, `terraform fmt -recursive` when `infra/**` HCL is staged, `hadolint` when a `Dockerfile` is staged, and `gitleaks` on every staged change; `commit-msg` runs commitlint; `pre-push` builds `@shared/*` and runs `bun run check`; `post-commit` rebuilds the graphify graph.
- Package versions are kept in sync across workspaces with `syncpack` (`bun run check-mismatches` / `bun run sync-packages`).
- **[hadolint](https://github.com/hadolint/hadolint)** lints both apps' `Dockerfile`s (best-practice + security rules for image builds). Runs both _locally_ — a pre-commit `staged` task (blocks the commit on findings; skips gracefully if `hadolint` isn't installed) — and in _CI_ (`security.yml`'s `hadolint` job, via `hadolint-action`, gated on `apps/*/Dockerfile` changing): a finding fails the PR. Config in `.hadolint.yaml`, one rule ID per suppression with a justification comment (mirrors `infra/.trivyignore`'s convention). Has no auto-fix mode, unlike `oxfmt`/`terraform fmt` — findings must be fixed by hand.
- **[fallow](https://docs.fallow.tools/)** is a _local_ static-analysis CLI configured by `.fallowrc.json` (repo root). It flags unused/dead code, semantic code duplication (≥3 occurrences, `**/lib/**` ignored), high complexity, and architecture drift across the `apps/*` + `shared/*` workspaces. Run `fallow` from the repo root.
- **SonarQube** is the _CI_ code-quality backstop. It runs as the last step of `PR Checks` on every PR (dependabot excluded), reading the coverage the tests just wrote, and scans for bugs, vulnerabilities, and code smells — you don't run it locally.
- **[react-doctor](https://github.com/millionco/react-doctor)** is the React-specific scanner (security, performance, correctness, a11y, architecture; 0–100 health score). It runs both _locally_ — `bunx react-doctor@latest --verbose --scope changed` after React changes, full triage via the `react-doctor` skill (`/doctor`) — and in _CI_ (`react-doctor.yml`): PRs are gated on new **errors** (warnings advisory), pushes to `main` get a non-blocking health snapshot. Rule config lives in `doctor.config.*` if one exists.
- **[gitleaks](https://github.com/gitleaks/gitleaks)** scans for hardcoded secrets (API keys, tokens, credentials). Runs both _locally_ — a step in `.vite-hooks/pre-commit` scanning staged changes (`gitleaks protect --staged`; skips gracefully if `gitleaks` isn't installed) — and in _CI_ (`security.yml`'s `gitleaks` job, via `gitleaks-action`, unconditional on every PR): a detected secret fails the PR and gets commented inline. Config in `.gitleaks.toml` (extends gitleaks' default ruleset; allowlist path patterns for known non-secrets, e.g. `.env.example` files). No license key needed — this repo is a public personal-account repo, not a GitHub organization.

## Rules

The hard rules live in the rule files loaded alongside this one — `architecture.md` (where things live: triads, BFF boundary, shared packages), `conventions.md` (how code is written: Result flow, `.js` ESM imports, validation at the boundary, exports), `principles.md` (why), `infra.md` (Terraform: environments-as-config, local gates). Each rule is stated exactly once, in its owning file — don't restate them here or in commands.

## Codebase graph

This project has a knowledge graph at graphify-out/ (gitignored, generated locally via `bun run graphify:build`) with god nodes, community structure, and cross-file relationships. Use it to navigate the repo without re-reading files. Query the graph via the `graphify` MCP tools in any session.

Rules:

- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).

## Context management

When compacting, always preserve:

- The list of files modified this session
- Any unresolved type errors or lint/format violations
- The active task or goal
