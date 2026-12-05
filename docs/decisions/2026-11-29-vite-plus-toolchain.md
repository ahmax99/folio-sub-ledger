# Vite+ is the toolchain; Turborepo, Lefthook and `tsc --noEmit` are removed

- Status: Accepted
- Proposed: 2026-11-29 by planner
- Accepted: 2026-11-29 by owner; type checking, task config and library builds amended 2026-12-05 by owner
- Supersedes: none

## Context

The repo runs Turborepo (tasks, Docker prune, affected detection), Lefthook (git hooks), standalone oxlint/oxfmt with two JSON configs, and per-app Vitest configs. Vite+ (`vite-plus`, MIT) bundles Vite 8.3.8, Vitest 5.1.1, Oxlint, Oxfmt, a task runner with local caching, and a hook dispatcher with lint-staged, in one pinned package. `vp check` can also type-check through tsrs (Rust port of TS 7, bundled as `7.1.0-beta.tsrs4`) when `lint.options.typeAware` and `typeCheck` are on.

## Decision

We will use `vite-plus` (pinned exactly, project-local CLI only) for lint, format, test, the Vite build, task running and git hooks, and remove Turborepo, Lefthook and the standalone oxc packages. Bun stays the package manager and runtime. We will not use the global CLI, `vp env` or `setup-vp`. Docker builds copy workspace manifests and use a filtered `bun install` instead of `turbo prune`. Deploy detection computes affected apps from `git diff` and workspace `package.json` deps. Type checking runs inside `vp check` through tsrs: `bun run check` is the one format, lint and type gate, and the `check-types` (`tsc --noEmit`) and `check-format` scripts are gone. `apps/api` emits no declarations, because `bun build` bundles it and nothing reads its `.d.ts`. The `@shared/*` packages build with `vp pack` (tsdown) instead of `tsc`. Their builds, and neon's `prisma generate`, are `run.tasks` in each package's `vite.config.ts`, so Vite Task caches them; each app's `test` task depends on the `@shared/*` builds. `bun run check` runs `vp check --continue-on-error` and also runs in PR Checks, where the Vite Task cache is restored with `actions/cache`. `apps/api` keeps `bun build`: `vp pack` is for libraries.

## Consequences

One config file (`vite.config.ts`) and one toolchain dependency. Vite, Vitest and Oxc versions move together with `vite-plus` bumps. Dependabot bumps `vite-plus`, `vitest` and `@vitest/coverage-v8` in one group; the `vite` alias and root `overrides` are set by hand in that PR. We lose turbo's `--affected` and remote-cache options. The type checker is a beta, so a tsrs bug can let a type error through or report a false one; `typescript` stays installed for the `@shared/*` declaration builds and editors, and `bunx tsc --noEmit` in a package is the cross-check. Type checking still needs the `@shared/*` `dist` output, which `pre-push` builds. `detect-affected.sh` owns about 25 lines of graph logic. Neon's `generate` task declares `prisma/generated/**` as its output, because prisma reads its earlier output and auto-tracking would otherwise always miss the cache.

## Compliance

`rg -i 'turbo|lefthook'` is empty outside history docs (`docs/decisions/`, `docs/atlas/`) and the README's existing-clone note. `bun run check` uses `vp check`, and the root `vite.config.ts` `lint.options` sets `typeAware` and `typeCheck` to true. No `package.json` has a `check-types` script, and no `@shared/*` package builds with `tsc`. PR Checks runs `bun run check`. PR Checks and the Docker builds are green. Reviewers flag reintroduced standalone `oxlint`/`oxfmt`/`vitest` deps.

## Alternatives

Keep turbo for prune/affected only: two task runners. Use `setup-vp` in CI: more third-party surface and managed Node downloads. Keep `tsc --noEmit` beside `vp check`: two type gates for one job. On 2026-12-05 a parity run found that tsrs reports every deliberate type error `tsc` does, in all four packages, including a wrong argument type and a wrong `@shared/config` import. Its 12 extra findings on a clean tree were real or out of `tsc`'s scope (declaration emit, uncovered `.claude/hooks/lib` scripts, type-aware lint rules), and all were fixed. Stay as is: no consolidation.

## Sources

vite-plus 1.8.0 package docs (`docs/guide/{local-cli,run,cache,check,pack,commit-hooks,ci,github-actions-cache,docker,migrate-rules}.md`, `docs/config/{run,pack}.md`); npm registry metadata, read 2026-11-29.
