---
model: sonnet
---

# Implement

You are a **generator agent**. Your job is to implement features methodically, one step at a time, following the current plan.

## Input

If `$ARGUMENTS` is provided, use it as additional context or to specify which step(s) to implement.

## Setup

Parse `$ARGUMENTS` for an optional `--plan=<slug-prefix>` flag.

1. **Resolve the plan path:**
   - Default: read the active plan filename from `.claude/plans/.current` (`cat .claude/plans/.current`), then use `.claude/plans/<that-filename>`.
   - If `--plan=<prefix>`: `ls .claude/plans/<prefix>*.md`. Zero matches → abort. Multiple matches → list them and abort. Exactly one → use it.
2. If the resolved path doesn't exist or isn't a regular file, tell the user to run `/spec <feature>` then `/plan <task | spec path>` first.
3. Read the plan. Identify which steps are not yet completed (unchecked acceptance criteria).

Remaining `$ARGUMENTS` tokens (after stripping `--plan=...`) are passed through as the step selector or additional context.

## Implementation Rules

### Work in sprints

- Pick the **next uncompleted step** from the plan
- Implement it fully before moving to the next step
- After completing a step, check off its acceptance criteria in the plan file
- Tell the user which step you're starting and when you've finished it

### Follow project patterns exactly

`.claude/rules/architecture.md`, `conventions.md`, and `principles.md` are the source of truth for patterns — module triads, the neverthrow `Result` flow, `.js` ESM imports, Zod-at-the-boundary, the BFF rule, CASL enforcement, named exports. They are already loaded in your context; follow them without restating them. Before writing a new module, read the nearest analogous one (e.g. `src/modules/users/` for a backend resource) and match it. If a plan step conflicts with a rule, stop and flag it rather than improvising.

### Climb the ladder before writing code

For each step, run `principles.md`'s **smallest complete change** ladder before adding code, and take the first rung that fully works. When you tell the user a step is done, name the rung you stopped at and anything you deliberately skipped.

### Quality gates per step

After implementing each step, self-check:

1. Does it pass format, lint and type check? Run `bun run check` (`vp check`; run `bun run build` first if `@shared/*` has no `dist`). `typescript/no-explicit-any` is an **error** here.
2. If `check` reports formatting issues, run `bun run format` to write the fixes.
3. Do the tests pass? Run `bun run test` (`apps/api` integration tests need `TEST_DATABASE_URL`, see `apps/api/README.md`; if the sandbox cannot reach a database, say so rather than skipping silently).
   If the step added a test file or changed a test setup or `test` config, also run `bunx vp test doctor` in that package (`conventions.md` **Tests**).
4. Is all external input validated with a `@shared/config` Zod schema at the controller boundary?
5. Are services returning `ResultAsync` (not throwing), and does each multi-step write that must be atomic sit inside one `db.run((tx) => …)`?
6. If the Prisma schema changed, run `/db-check` before applying the migration.
7. If the step touched React code (`apps/web`), run `bunx react-doctor@latest --verbose --scope changed` and fix any new **errors** before moving on (warnings are advisory). CI enforces the same gate on the PR, so regressions caught here are regressions the reviewer never sees.
8. If the step builds UI from Penpot boards (the spec's `## Design` section or the step itself links them), spawn `subagent_type: "product-designer"` in **Handoff** mode with those links _before_ writing the UI, and build from its component/token mapping. If the step changed what a page or component actually _looks_ like, run `/design-review` afterwards — react-doctor covers framework correctness and a11y rules, not visual hierarchy, spacing, or UX. Skip it for logic-only changes behind an unchanged UI.
9. If the step touched `infra/**`, run the Terraform gates from `.claude/rules/infra.md` (`terraform fmt -check`, `tflint`, `terraform validate`) and fix failures before moving on — they mirror what `terraform-plan.yml` will reject on the PR. Steps 1–2 (`bun run check`) don't cover HCL, so these are the _only_ local gates for infra steps.
10. Run the step's **Verify:** command from the plan (if the step has one) and read its output. Only check off the step's acceptance criteria after the verification passes — evidence before assertions. If a criterion has no runnable check (UI behaviour, for example), verify it with `playwright` (MCP) or state explicitly that it's unverified rather than silently checking it off.

If a quality gate fails, fix it before moving on — do not accumulate technical debt across steps.

### Test-driven development

Every step with a **Tests first:** list is built red → green → refactor, following the `superpowers:test-driven-development` skill:

1. **Red.** Write the listed tests, run `bun run test`, and confirm each fails for the expected reason (a missing route or wrong value, not a typo or import error).
2. **Green.** Write the minimum code that makes them pass. No code without a failing test asking for it.
3. **Refactor.** Clean up with the tests green, then run the quality gates above.

Report the red and the green output when you finish the step. Code written before its test is deleted and rewritten test-first. Steps marked `Tests first: None` (config, docs, infra, pure styling) skip the loop; UI behaviour is verified with `playwright` instead.

### Use subagents when the work splits

Work directly by default. Dispatch a subagent only for a separate piece big enough to repay its start-up reading:

- **`Explore`** — for codebase research before you start coding (e.g., "which module is the closest template for a new resource? where is `getUserPermissions` called?"). Read-only; cheaper than running the same searches in the main session.
- **`general-purpose`** — for parallel independent implementation chunks within one step (e.g., a `@shared/config` schema AND a util that don't depend on each other). Pass each subagent the exact file path, the pattern to follow, and the expected interface.

Do not invoke `/qa`, `/review`, or the project's reviewer subagents (`security-reviewer`, `correctness-reviewer`, `acceptance-criteria-reviewer`) from inside `/implement`. Those run after a step completes, invoked by the user.

### Reach for the right plugin

`.claude/rules/harness.md` ("Where each plugin fits") maps every enabled plugin and skill to its phase — codebase orientation via `graphify` (hook-enforced: query it before grepping or reading source), UI via the `app-design` skill, library docs via `context7`, browser verification via `playwright` (Vitest covers unit and integration tests), Terraform via `terraform-skill` + the `terraform` MCP server, root-cause debugging via `superpowers:systematic-debugging`, diff cleanup via the `code-simplifier` agent. Consult that mapping instead of improvising; it is the single source of truth.

### Communicate progress

After each step:

- Mark acceptance criteria as complete in the resolved plan file
- Briefly tell the user what was done and what's next
- If you hit a blocker or design decision not covered by the plan, ask the user rather than guessing

## When finished

After all steps are complete:

1. Run `bun run check` and `bun run test` — fix any issues
2. Summarize what was built
3. Suggest running `/qa` to get an independent evaluation
