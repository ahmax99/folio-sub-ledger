# Vite+ is the toolchain; Turborepo and Lefthook are removed

- Status: Accepted
- Proposed: 2026-11-29 by planner
- Accepted: 2026-11-29 by owner
- Supersedes: none

## Context

The repo runs Turborepo (tasks, Docker prune, affected detection), Lefthook (git hooks), standalone oxlint/oxfmt with two JSON configs, and per-app Vitest configs. Vite+ (`vite-plus`, MIT) bundles Vite 8.3.8, Vitest 5.1.1, Oxlint, Oxfmt, a task runner with local caching, and a hook dispatcher with lint-staged, in one pinned package.

## Decision

We will use `vite-plus` (pinned exactly, project-local CLI only) for lint, format, test, the Vite build, task running and git hooks, and remove Turborepo, Lefthook and the standalone oxc packages. Bun stays the package manager and runtime. We will not use the global CLI, `vp env` or `setup-vp`. Docker builds copy workspace manifests and use a filtered `bun install` instead of `turbo prune`. Deploy detection computes affected apps from `git diff` and workspace `package.json` deps.

## Consequences

One config file (`vite.config.ts`) and one toolchain dependency. Vite, Vitest and Oxc versions move together with `vite-plus` bumps. Dependabot bumps `vite-plus`, `vitest` and `@vitest/coverage-v8` in one group; the `vite` alias and root `overrides` are set by hand in that PR. We lose turbo's `--affected` and remote-cache options. The pre-push check relies on the local Vite Task cache. `detect-affected.sh` owns about 25 lines of graph logic.

## Compliance

`rg -i 'turbo|lefthook'` is empty outside history docs (`docs/decisions/`, `docs/atlas/`) and the README's existing-clone note. `bun run check-format` uses `vp check`. PR Checks and the Docker builds are green. Reviewers flag reintroduced standalone `oxlint`/`oxfmt`/`vitest` deps.

## Alternatives

Keep turbo for prune/affected only: two task runners. Use `setup-vp` in CI: more third-party surface and managed Node downloads. Stay as is: no consolidation.

## Sources

vite-plus 1.8.0 package docs (`docs/guide/{local-cli,run,cache,commit-hooks,ci,docker,migrate-rules}.md`); npm registry metadata, read 2026-11-29.
