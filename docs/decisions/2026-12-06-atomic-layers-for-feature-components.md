# Atomic-design layers for feature components

- Status: Accepted
- Proposed: 2026-12-06 by planner
- Accepted: 2026-12-06 by the product owner
- Supersedes: none

## Context

The rule files apply atomic-design layers (`atoms/`, `molecules/`, `organisms/`, `layout/`, `common/`) only to `apps/web/src/components/`, and say feature UI lives flat in `features/<name>/components/` (`.claude/rules/architecture.md` "Component system", `conventions.md` "Frontend Components (web)"). The code has already diverged: `features/organization/components/` uses `molecules/` and `organisms/`, while `account`, `auth`, `error`, `invitations` and `mailing` are flat. Reviewers and agents have two contradictory patterns to copy, and a flat folder hides which components own behaviour (hooks, queries, mutations) and which are plain presentation.

Options: (a) layers everywhere, (b) flatten `organization` back to match the rule, (c) leave it per feature.

## Decision

We will lay out every `features/<name>/components/` in the same `atoms/`, `molecules/` and `organisms/` layers as `src/components/`.

- **Classification.** Atom: one element or a preset of a shared atom, importing shared atoms only. Molecule: presentational composition, props in and JSX out, with no feature hooks, Query, mutations, forms, stores or navigation hooks. Organism: anything that owns behaviour (those hooks, CASL `Can`/`useAbility`, stores), or that composes feature molecules or organisms, or a shared organism.
- **Import direction.** The shared rule holds inside a feature: atoms never import molecules or organisms; molecules import atoms only. Across the boundary, a feature component may use shared `src/components` atoms, molecules and organisms at its own layer or below, so a feature molecule may wrap the shared `Tooltip`. A feature component may import another feature's component under the same rule. Shared atoms, molecules and organisms never import from `features/`; shared `layout/` may (it composes the page header).
- **No feature `layout/`, `common/` or templates.** The route file is the page: it composes shared `layout/` with feature organisms. A feature component that fills a page body is classified by what it contains, like any other.
- **Email templates stay out of `components/`.** They are server-only and live in `features/<name>/server/emails/*.server.tsx`, where the `.server` suffix keeps them out of the client bundle.
- **No barrels in feature layers.** Import by file path, as `organization` does today.

Technical reason: one pattern for every component folder, and the layer folder tells a reader whether a component owns behaviour before they open it. Business reason: the multi-firm work (#109) and the members/invitations pages will add many feature components soon; settling placement now avoids a second, larger move later.

## Consequences

- Easier: placing a new component, reviewing it (layer = expected imports), and finding which components touch data.
- Harder: a component whose role changes (gains a hook, or composes a sibling molecule) must move layer, which changes its import paths. `MemberRow` moves from `molecules/` to `organisms/` for that reason, because it composes the feature molecule `MemberEmail`.
- Every existing flat feature component moves once, with its test in `<layer>/__tests__/`. Open branches touching those files (#131, #132, #109) must rebase over the renames.

## Compliance

Manual review by `correctness-reviewer` ("atomic-design component folders are respected", extended to feature folders). A runnable check used by the implementing plan: no file sits directly in `features/*/components/`, and `grep` finds no upward import (atoms importing molecules or organisms, molecules importing a sibling molecule or any organism). A lint fitness function (`no-restricted-imports` overrides per layer) is a possible follow-up, not part of this decision.

## Alternatives

- **Flatten `organization` back (b).** Matches today's rule text, but throws away a structure that already helps on the largest feature, and leaves organisms and presentation mixed.
- **Per-feature choice (c).** Keeps two patterns alive, which is the problem this solves.
- **Relax "molecules import atoms only" inside features.** Would keep `MemberRow` a molecule, but gives features a looser rule than `src/components` for no gain.

## Sources

- `.claude/rules/architecture.md` "Component system", "Feature modules"; `.claude/rules/conventions.md` "Frontend Components (web)".
- GitHub issues #131, #132, #109 (overlapping files).
