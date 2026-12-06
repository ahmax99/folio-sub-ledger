# One CASL rule set for both apps, in @shared/config

- Status: Accepted
- Proposed: 2026-12-06 by planner
- Accepted: 2026-12-06 by ahmax99
- Supersedes: none

## Context

The API (`apps/api/src/modules/auth/permission.ts`) and the web app (`apps/web/src/features/auth/lib/permission.ts`) each wrote their own CASL rules. The copies drifted: the API grants `read`/`update` on `Organization`, the web copy does not, so the UI hides what the backend allows (GitHub issue #118). The two apps build abilities differently (`createPrismaAbility` for `accessibleBy` queries, `createMongoAbility` in the browser), but both accept the same raw rules.

## Decision

We will define the rules once, as `memberRules(member)` in `@shared/config` (`src/permissions/memberRules.ts`), returning plain raw rules (`{ action, subject, conditions }`). Each app keeps its own `getUserPermissions`, which only passes `memberRules(member)` to its ability factory. The shared package defines the action and subject names as plain string types and takes no runtime CASL dependency; `@casl/ability` is a dev dependency used only by its test.

The rules keep the shape required by `2026-11-21-owners-get-analyst-abilities.md`: the base rules apply to every role and the Owner rules are added on top.

Technical reason: one source of truth removes a class of drift bugs where the UI and the backend disagree about what a user may do. Business reason: a user never sees a button the API refuses, or misses one it allows.

## Consequences

- A new rule is added in one file and reaches both apps; a change there is a change to backend authorization, so it gets the same review as `permission.ts` did.
- Conditions must stay expressible in both the Prisma and the Mongo query languages: plain equality on scalar fields (`{ id }`, `{ orgId }`). A rule needing Prisma-only operators would have to be added in the API alone, reintroducing a difference on purpose.
- The web `AppAbility` must list every subject the shared rules use (`Organization`, `Invitation`), or `createMongoAbility<AppAbility>` stops type-checking.

## Compliance

- `shared/config/src/permissions/__tests__/memberRules.test.ts` covers each role.
- Both `permission.ts` files contain no `can(` call; reviewers reject a new inline rule list in either app.

## Alternatives

- **Keep two copies and add a parity test.** Still two places to edit; the test only catches drift after the fact.
- **Export a built ability from `@shared/config`.** Would force one ability factory on both apps and add `@casl/prisma` (and Prisma types) to the shared package.

## Sources

- GitHub issue #118
- CASL docs: raw rules are accepted by `createMongoAbility` and `createPrismaAbility`
