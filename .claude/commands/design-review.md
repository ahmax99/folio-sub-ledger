---
name: design-review
description: Comprehensive design review of UI changes — impeccable critique + audit driven through a real browser via Playwright
---

Conduct a design review of the current UI changes (this branch vs `origin/main`,
or the scope the user names).

This command reviews **design quality** — visual hierarchy, consistency,
responsiveness, accessibility, polish — and, through the `ux-researcher`
agent, **usability**: whether a persona can complete the job the changed UI
serves. Code correctness is `/qa`'s job; don't duplicate it here.

## Prerequisites

1. Identify the changed UI surface: `git diff origin/main --stat` filtered to
   `apps/web/src/` — note the pages/components touched and which
   routes render them.
2. Ensure the dev server is running (`bunx vp run web#dev`,
   default http://localhost:3000). Start it in the background if it isn't.
3. This review leans on the impeccable plugin and the Penpot MCP server. If
   either is unavailable, say so and run the phases that remain.
4. Collect the intended boards: the `## Design` links of the active spec, if
   any.

## Review phases

1. **Critique** — run `/impeccable critique` against the changed routes: UX
   hierarchy, clarity, information architecture, emotional resonance.
2. **Audit** — run `/impeccable audit` for the technical checks: accessibility
   (WCAG 2.1 AA), performance, responsive behavior, anti-pattern detection.
3. **Browser verification (Playwright)** — for each changed route: navigate,
   snapshot, and check at desktop (1440px), tablet (768px), and mobile (375px)
   widths; exercise the primary interaction flows (forms submit, dialogs open,
   states change); capture the console for errors/warnings.
4. **Convention check** — verify the diff respects the shadcn skill's critical
   rules (semantic tokens, no raw hex, component composition) and repo placement
   rules (atomic-design layers, feature folders, CVA, `data-slot`).

5. **Task walkthrough (ux-researcher)** — spawn `subagent_type:
   "ux-researcher"` with mode "Task walkthrough", the dev server URL, the
   changed routes, and the active spec's acceptance criteria if one exists.
   Run it after phase 3 has finished, not in parallel: it uses the same
   Playwright browser.
   Its findings use Nielsen severity (4–1); merge them into the report below
   as 4 → Blockers, 3 → High-Priority, 2 → Medium-Priority, 1 → Nitpicks,
   each tagged `[Usability]`.

6. **Penpot critique (product-designer)** — spawn `subagent_type:
   "product-designer"` in mode "Critique" with the dev server URL, the changed
   routes, screenshots of those routes and the intended boards, after phase 5.
   It reads the intended boards and compares them with the screenshots; it
   writes nothing to the Penpot file. It lists drift from the intended boards.
   Merge its findings into the report below, tagged `[Penpot]`.

## Report

Produce a markdown report with findings categorized as:

- **Blockers** — broken flows, inaccessible controls, unusable on a viewport
- **High-Priority** — clear design defects: contrast failures, hierarchy
  problems, missing loading/empty/error states
- **Medium-Priority** — inconsistencies with the design system or conventions
- **Nitpicks** — prefix with "Nit:"; polish suggestions

For each finding: the route/component, what's wrong, and the concrete fix.
Link the intended Penpot board each `[Penpot]` finding concerns. Lead the report with a one-paragraph overall
verdict that covers both design quality and the walkthrough's task results, and
include the walkthrough's task table and its "Open questions for real users" at
the end.
