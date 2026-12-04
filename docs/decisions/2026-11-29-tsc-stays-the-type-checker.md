# `tsc --noEmit` stays the type checker; tsrs off in `vp check`

- Status: Accepted
- Proposed: 2026-11-29 by planner
- Accepted: 2026-11-29 by owner
- Supersedes: none

## Context

`vp check` can type-check through tsrs (Rust port of TS 7) when `lint.options.typeAware` and `typeCheck` are on. The bundled tsrs is `7.1.0-beta.tsrs4`. The repo uses TypeScript 7 `tsc`, and nothing documents parity between the two.

## Decision

We will keep `typeAware: false` and `typeCheck: false`, and keep `check-types` as `tsc --noEmit` per package, run through `vp run --cache --filter '!./' check-types`.

## Consequences

Type checking is a separate command from `vp check`. Revisit once tsrs is non-beta and a parity run over all four tsconfig packages gives identical diagnostics.

## Compliance

The root `vite.config.ts` `lint.options` shows both flags false. `bun run check-types` runs `tsc`.
