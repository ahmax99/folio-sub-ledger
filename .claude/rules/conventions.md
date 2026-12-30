---
description: Code conventions, patterns, and style requirements
---

# Conventions

The concrete "how to write code here" rules. `architecture.md` covers _where things live_; `principles.md` covers _why_. `oxfmt` (run through `vp check`) owns pure style (single quotes, no semicolons, 2-space, 80 cols, no trailing commas) — these are the conventions it can't enforce.

- The backend uses ESM with explicit `.js` import extensions (`import { x } from './foo.js'`) even though sources are `.ts` — match this in `apps/api`.
- Prefer the neverthrow `Result` pattern in backend services over throwing across layers; only throw `AppError` inside the `catchAsyncError`-wrapped body.
- Put shared types/schemas in `@shared/config` so both apps stay in sync.

## Code Style

- Use `const` arrow functions, never `function` declarations: `const fn = () => {}` not `function fn() {}`. This covers components too, including shadcn components: `shadcn add` emits `function`, so convert a new one before committing it. oxlint's `eslint/func-style` (`expression`) fails `vp check` on a declaration. **Exception:** TypeScript function overloads need the `function` keyword; disable the rule on that line with an `oxlint-disable-next-line` directive that says why after `--`.
- Let TypeScript infer return types: no `): Type =>` on functions, and never on components (no `React.FC`, `JSX.Element` or `ReactElement` either). Keep an annotation only when removing it fails `vp check`: the return type types the inner handler's parameters (`withRequestLogging`), keeps a union of outcomes from widening (`Promise<InviteOutcome>`, `Promise<Guarded<…>>`), or is a type guard (`(x): x is T =>`). Test it by deleting the annotation and running `vp check`, after rebuilding `@shared/*` if the function lives there.
- Put a blank line before every `return` that is not the first statement of its block, above any comment that belongs to the return. `folio/padding-before-return`, a local oxlint rule in `lint/folio-plugin.js`, fails `vp check` without it, and `vp check --fix` adds it.
- Prefer `switch-case` over `else-if` chains when 3 or more branches test the same discriminant expression. For simple value-to-value mappings, prefer a `Record<K, V>` lookup table over both (exhaustiveness is enforced by the type).

## Comments

Write no new comments in `apps/` and `shared/`, tests, SQL, CSS and Dockerfiles included. Before you write one, decide what it is:

- **Tautology** (repeats the code): leave it out.
- **Excuse** (explains a hack): fix the hack. If the fix is out of scope, tell the user or name it in the PR, so it becomes an issue instead of a comment.
- **Decision record** (an important, non-obvious reason): write it in an ADR if it passes the test in `docs/decisions/README.md`. Point to it only where a reader could break the decision, on a line of its own: `// See docs/decisions/<file>.md`.
- **A smaller reason**: put it in a name, a type, or a test whose title states the behaviour, so breaking it fails something. Otherwise it goes in the commit message.

When you change code, delete any **stale** comment it leaves behind, and never edit an applied migration to do so.

`folio/no-new-comments`, a local oxlint rule in `lint/folio-plugin.js`, fails `vp check` when a TS or JS file has more comments than `lint/comment-baseline.json` allows. Each `//` line counts as one. Tool directives (`oxlint-disable`, `@ts-expect-error`) and ADR pointers don't count; give a directive its reason on the same line, after `--`. Never raise a number in the baseline, except to move an entry when you rename or split its file. No lint rule covers SQL, CSS or Dockerfiles, so review holds those. `infra/**` keeps the justification comments that `infra.md` requires.

Existing comments go down over time with the `delete-comment` skill. Don't delete one that states a lock order, a hook order or a security rule until a test or an ADR holds it.

## Tests

- In both apps, tests live in a `__tests__/` folder next to the code they cover (`apps/api/src/modules/users/__tests__/user.controller.test.ts`, `apps/web/src/features/auth/utils/__tests__/pkce.test.ts`).
- In `apps/api`, seed and request through the shared helpers in `src/test/fixtures.ts` and the identities in `src/test/identities.ts` instead of redefining them per file.
- In `apps/web`, `*.test.ts` runs in Node and `*.test.tsx` in jsdom. Render components with `renderWithProviders` (`src/test/render.tsx`, a real memory router + QueryClient) and fake the backend with `src/test/http.ts`.
- After you add a test file, or change a test setup file or a package's `test` config, run `bunx vp test doctor` in that package. It runs the suite under each candidate pool and isolation setting and recommends one. Fix a test that fails only under a candidate pool. Some `apps/web` tests still fail with `isolate: false`; don't add to them. Put an accepted recommendation in its own commit with the doctor's timings. `apps/api` needs `TEST_DATABASE_URL` for it.
- `apps/web` runs on the `vmForks` pool, where jsdom's `window.location` cannot be redefined. Mock the module that navigates (for example `leaveAndSignOut`) instead of `vi.stubGlobal('location', …)`.

## Validation

- Validate all external input (request `body` / `query` / `params`, headers, env) with a Zod schema at the boundary — for the backend that's the Elysia route options (e.g. `body: UserModel.updateUserBody`), never inside a service.
- Schemas live in `@shared/config` as `*.model.ts` and are imported by both apps. Add new validation there, not in an app.

## Transactions

- Services query through `db.run((tx) => …)` (there is no separate model layer). Each `run` is one transaction, so put a multi-step write that must be atomic inside a single `run`.
- When a transaction spans helpers, thread the `tx` client (`Prisma.TransactionClient`) into each Prisma call rather than reaching for the singleton `prisma`.

## Auth Context

The auth/authorization mechanics (Cognito JWT via `authPlugin`, `getUserPermissions`, the BFF clients) are described in `architecture.md` — the rules here are just: gate protected routes with the `auth: true` macro (`organization: true` for routes that touch organization data, which also resolves `org: OrgContext` (`member`, `ability`, `db`)), and enforce the resolved ability on **every** query (`accessibleBy(ability).ofType('<Model>')` in list `where` clauses, `ability.can('<action>', subject('<Model>', record))` on single resources). Authenticating without consulting the ability is broken authorization.

## Exports

Always use named exports, never default exports — except where a framework entry requires one (`src/server.ts`, `vite.config.ts`). TanStack routes export a named `Route`.

## Frontend Components (web)

- Use CVA (`class-variance-authority`) for variant systems in atoms and organisms; co-export `<Name>Variants` alongside the component for consumers that need raw class strings.
- Mark each component's root element with `data-slot="<component-name>"` (e.g. `data-slot="button"`) to enable parent styling via attribute selectors.
- Compose subcomponents (e.g. `Card`, `CardHeader`, `CardContent`) as separate named exports from a single file — not separate files.
- Every component is isomorphic (SSR then hydrated). `'use client'` is a no-op under TanStack Start; existing ones are kept as a readability marker for interactive components, but don't rely on it for any boundary.
- Feature-specific components go in their layer under `features/<name>/components/`, never in `src/components/` (layers and import rules: `architecture.md` **Component system**).
- The `modern-web-guidance` skill never overrides a shadcn component with a native element (`<dialog>`, `popover`, anchor positioning); its limits are in the `app-design` skill.
- No component imports server-only code (`env`, `serverApiClient`, any `*.server.ts`); it reaches the BFF only through a `<name>.functions.ts` server function. Components that only display loader data take props and use no hooks.

## Rendering and data (web)

- Page data comes from a route `loader` that calls `context.queryClient.ensureQueryData(...)` with the feature's `queryOptions` (whose `queryFn` is a server function in `features/<name>/<name>.functions.ts`); the component reads it with `useSuspenseQuery`, never by fetching inside a component. Validate server-function input with `.validator(<Zod schema>)` — it is an external boundary like any route.
- Session-dependent context (the current `user`) is resolved in the layout route's `beforeLoad` (`_main`, `_authorized`) through `context.queryClient.fetchQuery(sessionQueryOptions)`, never by calling the server function directly, and read with `Route.useRouteContext()`. After a mutation that changes the user or their firm, invalidate `sessionQueryOptions.queryKey` before navigating.
- Writes go through `useMutation`; after one, invalidate the affected query keys (`queryClient.invalidateQueries`) rather than `router.invalidate()`; navigate with `useNavigate()` / `<Link to>` (typed routes), never `window.location` except for off-site or full-document redirects (`reloadDocument` on links to `/api/auth/*`).
- Server routes return `Response` objects; for redirects use `redirectResponse()` from `lib/redirectResponse.ts`, not `Response.redirect()` (its immutable headers drop the session's `Set-Cookie`).
- Search params a page depends on are declared with `validateSearch` on its route, passing a Zod schema (Router accepts Standard Schema) with `.catch()` defaults so a bad value falls back instead of throwing.

## Error Handling

The pipeline itself (`catchAsyncError` → `ResultAsync<T, AppError>` → `handleApiError` → `errorHandler`, error codes from `@shared/config`) is described in `architecture.md`. Conventions on top of it:

- Prefer the shared `catchError` utils over hand-written `try/catch`. Choose by intent: `catchAsyncError(promise)` reports to Sentry — use it when a throw is genuinely exceptional; `catchSyncError(() => …)` does not — use it for expected, recoverable failures (input validation, parsing untrusted data, `new URL(...)`, `JSON.parse`). Each app has its own copy: backend `src/error/utils/catchError.ts`, frontend `src/features/error/utils/catchError.ts`.
- Handle Results as values (`.match(...)`, `.unwrapOr(...)`); reserve raw `try/catch` for cases the helpers can't express. Never leak internal stack traces in responses.
