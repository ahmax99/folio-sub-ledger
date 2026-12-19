# Project Architecture

## Overview

Bun workspace monorepo on **Vite+** (`vite-plus`: lint, format, test, build, tasks, git hooks); **Bun** is the package manager and runtime. Two apps and shared packages:

- `apps/api` — Elysia REST API (Bun runtime), deployed as a Lambda container.
- `apps/web` — TanStack Start v1 / React 19 app (Vite + Nitro) that acts as a **BFF** (Backend-for-Frontend) in front of the Elysia API.
- `shared/config` — Zod schemas (`*.model.ts`), shared error definitions and the `AppError` class. Published as `@shared/config`.
- `shared/neon` — Prisma client for Neon serverless Postgres. Published as `@shared/neon`.
- `shared/typescript-config` — base tsconfigs extended via `extends`.

Workspaces are `apps/*` and `shared/*`. Cross-package deps use `workspace:*`.

## Backend (`apps/api`)

Elysia app composed from plugins. Entry is `src/index.ts`: load secrets → mount logger/helmet/cors → `.use(routes)`.

**Module layout** under `src/modules/<name>/`:

- `*.plugin.ts` — an Elysia plugin that `.decorate()`s the service(s) onto the context.
- `*.controller.ts` — defines routes, `.use()`s its plugin + `authPlugin` + `errorHandler` + `openapi`. Validates with Zod schemas from `@shared/config` (e.g. `UserModel.updateUserBody`). Wraps every service call in `handleApiError(...)`.
- `*.service.ts` — pure data logic. Returns `ResultAsync<T, AppError>` (neverthrow), never throws to the caller.

Routes are aggregated in `src/routes/index.ts` under prefix `/api/v1`; OpenAPI/Swagger is served there.

**Error handling:**

- Services wrap promises in `catchAsyncError(promise)` (`src/error/utils/catchError.ts`), which returns a `ResultAsync` and maps any thrown value to an `AppError` via `mapToAppError` (also captures to Sentry).
- Inside service logic, signal failures by `throw new AppError('NOT_FOUND' | 'FORBIDDEN' | ..., msg)`. The `AppError` class, the error codes (`errorDefinition`) and `toErrorResponse` (which turns an `AppError` into the `ErrorBody` response, for the API's `errorHandler` and the BFF's `withRequestLogging`) live in `@shared/config`; each app keeps its own `catchError`, because the Sentry SDKs differ.
- Controllers call `handleApiError(resultAsync)`, which awaits the Result and re-throws `result.error`; the mounted `errorHandler` plugin converts it to the HTTP response.

**Auth & authorization:**

- `authPlugin` (`src/modules/auth/auth.plugin.ts`) exposes an `auth: true` route macro. It reads a Bearer token, **falling back to the `X-Id-Token` header** (SSR/Lambda calls put the SigV4 signature in `Authorization`). It verifies the Cognito JWT (`jose`) and resolves `user: AuthUser` (`cognitoSub`, `email`, `name`). Cognito groups play no part in authorization.
- `organizationPlugin` (`src/modules/organizations/organization.plugin.ts`) exposes the `organization: true` macro, which implies `auth: true` and also resolves `org`, an `OrgContext` of the caller's `member` record in the request's active firm (`id`, `orgId`, `role`, or `null` before firm setup), its `ability`, and `db`, a database handle bound to that firm. One identity may have a `users` row in several firms; the active firm comes from the `X-Org-Id` header (`ORG_ID_HEADER`). Without the header, a caller with one firm gets it and a caller with several gets 400; a firm the caller is not in returns 404, the same as an unknown id; a malformed id returns 400 (`docs/decisions/2026-12-05-several-firms-per-user.md`). Controllers pass `org` to a service whole, as its last argument (`UserService.update(id, body, org)`); a service that needs only `db` takes just `db`. Routes that touch organization data use it instead of `auth: true`.
- Authorization is **CASL + Prisma**. `getUserPermissions(member)` (`src/modules/auth/permission.ts`) builds an `AppAbility` from `memberRules(member)` in `@shared/config`, the one rule set both apps use. Services receive the ability and enforce it two ways: `accessibleBy(ability).ofType('<Model>')` in `where` clauses for list queries, and `ability.can('update', subject('User', user))` for single-resource checks. Unauthenticated callers get no permissions.

**Organization isolation** (one shared schema; each firm is an organization). CASL is the primary gate and Postgres RLS is the safety net:

- Services query only through the `org.db` the `organization` macro resolves (built by `organizationDb` in `src/modules/organizations/organization.db.ts`). `db.run((tx) => …)` returns a `ResultAsync` and runs one transaction that switches to the non-owner `folio_app` role and sets `app.org_id` transaction-locally, so nothing leaks through Neon's pooler. Before firm setup, `db` is bound to the caller's `cognitoSub` and can read only their own `users` row. Never query the `prisma` singleton in a service: the runtime users (`folio_runtime_a` / `folio_runtime_b`) hold no table privilege, so only `folio_app` inside `db.run` can read.
- Every organization-scoped table has `id String @id @default(uuid(7)) @db.Uuid`, an `org_id` of type `@db.Uuid`, `@@unique([orgId, id])`, indexes that lead with `org_id`, and composite foreign keys `(orgId, parentId)` → `(orgId, id)` to other organization-scoped tables. Its migration enables **and forces** RLS with a policy on `NULLIF(current_setting('app.org_id', true), '')::uuid`, so an unset setting matches nothing. `organization.isolation.test.ts` fails for any table without forced RLS.
- Another firm's resource returns 404, the same as one that doesn't exist.
- A write that can lower a firm's Owner count locks the organization row first and counts Owners in the same `db.run` (`membership.service.ts`; `docs/decisions/2026-12-05-last-owner-guard-organization-row-lock.md`).

Secrets: in production, `loadSecrets()` reads the runtime database secret from AWS Secrets Manager (`DATABASE_URL_SECRET_NAME`): JSON `{ host, database, active, passwords }`, validated by `DatabaseModel.runtimeSecret` in `@shared/config`. It pins the `active` runtime user at cold start and gives Prisma a password provider that re-reads that user's password every `DATABASE_PASSWORD_TTL_MS`. The migrate job in `deploy.yml` writes the secret once per Neon project (`set-up-runtime-credential.sh`); the passwords do not expire. In dev it reads `.env`. Env is validated with `@t3-oss/env-core` in `src/config/env.ts`.

## Frontend (`apps/web`)

TanStack Start (file-based TanStack Router, SSR via Nitro). The app is a **BFF**: browser code never calls the Elysia backend directly — it calls server functions (`createServerFn`) or `/api/*` server routes, which forward to Elysia server-side with the auth token attached.

**Routes** under `src/routes/` (`routeTree.gen.ts` is generated by the Vite plugin and committed):

- `_authorized.tsx` + `_authorized/` — pages requiring a session. Its `beforeLoad` reads the session with `context.queryClient.fetchQuery(sessionQueryOptions)` (`features/auth/lib/queries.ts`), which holds the caller's firm list, and redirects to `/auth/login` when signed out or to `/setup` before firm setup; children read `firms` from route context.
- `_authorized/firms/index.tsx` is the firm chooser (one firm redirects straight to it). `_authorized/firms/$orgId.tsx` is the firm layout: a firm not in `firms` is `notFound()`, the same as an unknown id, otherwise it loads the caller's member row (`currentMemberQueryOptions`) as `user`. Every firm page lives under it and passes `orgId` to every firm server function, which sends it as `X-Org-Id`. The firm id is never kept in a cookie or `auth_session`.
- `_main.tsx` + `_main/` — public pages with the header; `beforeLoad` reads the same session query and resolves `signedIn` (a failed lookup renders the signed-out header).
- Router runs `beforeLoad` on every navigation and every hover preload, so the session lives in Query: it is fetched at most once per `staleTime`, not once per navigation. A mutation that changes the session invalidates `sessionQueryOptions.queryKey`.
- `auth/login.tsx` — without `?error=`, its `beforeLoad` throws `redirect({ href: '/api/auth/login?…', reloadDocument: true })` (a 307 during SSR); with `?error=`, it renders `LoginError` with a retry link, so a failure that repeats cannot loop through Cognito.
- Path constants for redirects and the edge guard live in `src/lib/routes.ts`.
- `api/` — server routes (`server.handlers`), only for endpoints that need a raw HTTP `Response`: the OAuth redirects (`api/auth/*`), `api/images` (an `<img src>` target) and `api/config`. They are thin: they call a feature's `server/*.server.ts` helper, wrapped in `withRequestLogging`. Everything else is a server function.
- Data for pages comes from route `loader`s that prime TanStack Query (`context.queryClient.ensureQueryData(<feature>QueryOptions())`, whose `queryFn` calls a server function); the component reads it with `useSuspenseQuery` on the same options. `router.tsx` creates one `QueryClient` per request and wires SSR dehydration with `setupRouterSsrQueryIntegration`; `head()` sets per-page meta via `generatePageMetadata`, `pendingComponent` is the loading skeleton.
- `src/start.ts` registers global request middleware (Sentry, the edge route guard); `src/server.ts` / `src/client.tsx` are the entries; `src/router.tsx` builds the router.

**Feature modules** under `src/features/<name>/` mark the server/client boundary with **file suffixes**, following TanStack Start's [file organization](https://tanstack.com/start/latest/docs/framework/react/guide/server-functions) and [import protection](https://tanstack.com/start/latest/docs/framework/react/guide/import-protection). All other code is isomorphic: it runs during SSR and in the browser.

- `<name>.functions.ts` — the feature's `createServerFn`s, the only way browser code reaches the BFF besides `/api/*` routes. Safe to import anywhere: the client bundle gets RPC stubs. Each validates its input with `.validator(<Zod schema>)` and delegates to `server/`.
- `server/*.server.ts(x)` — server-only code: Elysia calls through the `ky` clients in `src/lib/serverApiClient.server.ts`, session and token handling, `env`, email rendering. The `.server.` suffix is the boundary: Start's import protection fails the build if the client graph reaches one. Use `serverApiClient` for unauthenticated GETs and `serverAuthApiClient` for authenticated calls (it injects the Cognito ID token as `X-Id-Token` and, in production, SigV4-signs the request to the Lambda Function URL — order matters; see comments in that file).
- `components/` — the feature's components, in `atoms/`, `molecules/`, `organisms/` (see **Component system**); `hooks/` — `useMutation` hooks whose `mutationFn` calls a server function (failures are reported once by the `MutationCache` in `src/lib/queryClient.ts`, so hooks don't handle errors themselves); `providers/`, `stores/`.
- `lib/queries.ts` — the feature's query-key factory and `queryOptions`, shared by loaders and components.
- `schemas/` — Zod; `lib/`, `utils/`, `constants/` — isomorphic helpers. Server-only code never goes here; give it the `.server` suffix instead. The same rule applies outside features: `config/env.server.ts`, `config/logger.server.ts`, `lib/serverApiClient.server.ts`, `lib/requestLogging.server.ts`.
- `serverAuthApiClient` gets the Cognito ID token from `getTokens()` (`features/auth/server/token.server.ts`), which refreshes it once per incoming request and shares it across that request's backend calls.
- No `client/` folder: TanStack Start has no client-only components. Wrap a genuinely browser-only piece in `<ClientOnly fallback>` or `createClientOnlyFn`.

**Forms** use TanStack Form through `useAppForm` (`src/lib/form.ts`, built with `createFormHook`): fields render as `<form.AppField name>{(field) => <field.Input label />}</form.AppField>` and the layout as `form.FormCard` / `form.Form` + `form.SubmitButton` (organisms `FormField.tsx` / `FormCard.tsx`). Pass the Zod schema as `validators: { onChange: schema }`; errors show once a field is touched. `onSubmit` awaits a mutation's `mutateAsync`. Backend validation failures come back as `{ error: { message, fields } }` (`ErrorModel` in `@shared/config`) and `form.Form` puts `fields` on the matching inputs. A form that must work without JavaScript passes `action` to `form.Form` and validates with `createServerValidate` (see the contact form).

**Component system**: atomic-design layers in `src/components/` (cross-feature shared UI) and in every `features/<name>/components/` (UI one feature owns). Shared layers:

- `atoms/` — primitives (Button, Input, Label, Skeleton, Spinner…); CVA for variants; root element marked `data-slot="<name>"`.
- `molecules/` — composites of atoms (Card, Avatar, AlertDialog, Tabs…); may expose named subcomponents (e.g. `Card` + `CardHeader` + `CardContent` from one file).
- `organisms/` — complex interactive components combining molecules (Field, ActionButton); may own local state and handlers.
- `layout/` — page structure blocks (`PageTemplate`, `PageHeader`, `RouteError`/`NotFound`, and `SignedInNotFound` for not-found under the app header).
- `common/` — marketing/cross-page sections (`HeroSection`, `FeatureSection`). `layout/` and `common/` exist only in `src/components/`.

Feature components live in `features/<name>/components/{atoms,molecules,organisms}/`, never directly in `components/` and never in `src/components/`. Pick the layer by what the component does ([ADR](../../docs/decisions/2026-12-06-atomic-layers-for-feature-components.md)):

- **Atom** — one element or a preset of a shared atom; imports shared atoms only.
- **Molecule** — presentational: props in, JSX out, with no feature hooks, Query, mutations, forms, stores or navigation hooks.
- **Organism** — owns behaviour (those hooks, CASL `Can`/`useAbility`, stores), or composes feature molecules or organisms, or a shared organism.

Atoms never import from molecules or organisms. Molecules import atoms only. Both rules hold inside `src/components/` and inside each feature. A feature component may use shared atoms, molecules and organisms at its own layer or below, and another feature's component under the same rule. Shared atoms, molecules and organisms never import from `features/`; only shared `layout/` may.

A feature has no `layout/` or page templates: the route file is the page and composes shared `layout/` with feature organisms. Email templates are server-only and live in `features/<name>/server/emails/*.server.tsx`. Tests go in `<layer>/__tests__/`; import components by file path, with no barrel files in feature layers.

**Auth flow** (`src/features/auth/`): OIDC with Cognito using `openid-client` + PKCE. State lives in **two** `iron-session` HttpOnly cookies — transient PKCE state in `auth_pkce`, and the completed session (holding only the refresh token) in `auth_session`. `features/auth/middleware/routeGuard.ts` is the request middleware (registered in `src/start.ts`) that gates `PROTECTED_ROUTES` (redirects to login if `auth_session` is absent) — it only checks cookie _presence_, not validity; real verification happens in the backend. [`docs/diagrams/auth-system-flow.html`](../../docs/diagrams/auth-system-flow.html) draws the whole lifecycle on one canvas — both cookies, all five BFF entry points, Cognito, and JWT verify → CASL. Read it before changing anything in `features/auth/`, the BFF clients, or `proxy.ts`.

Four invariants hold that design together. Each exists because the alternative broke something:

- **Two cookies, not one — do not merge them back.** An earlier version kept PKCE state and the session in a single `auth_session` cookie. Because the edge guard checks only presence, merely _starting_ a login wrote the cookie and looked authenticated — soft-locking the login page and letting half-authenticated visitors past the edge guard.
- **`auth_session` holds `refreshToken` and nothing else.** `sub` and email are always available from a freshly-minted ID token's claims or `getMe()`, so persisting them would only create a second, staleable source of truth.
- **The edge guard stays presence-only.** The middleware never decrypts the session — it is a routing convenience, not the security boundary. The backend's JWT verification is the real gate.
- **The ID-token hook must run before the SigV4 `signingHook`.** SigV4 claims the `Authorization` header for the AWS signature, so the Cognito ID token rides in `X-Id-Token` instead. See the comments in `lib/serverApiClient.server.ts`.

Where each concern lives:

| Concern                           | File                                                                                                      |
| --------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Session/PKCE schemas              | `features/auth/schemas/auth.schema.ts`                                                                    |
| Cookie & iron-session config      | `features/auth/constants/cookie.ts`, `features/auth/server/sessionConfig.server.ts`                       |
| Session cookie accessors          | `features/auth/server/session.server.ts`                                                                  |
| Login / callback / logout logic   | `features/auth/server/auth.server.ts`                                                                     |
| Refresh-token → ID-token exchange | `features/auth/server/token.server.ts`                                                                    |
| PKCE generators                   | `features/auth/utils/pkce.ts`                                                                             |
| Route handlers                    | `routes/api/auth/{login,callback,logout}.ts`                                                              |
| BFF → backend clients             | `lib/serverApiClient.server.ts`                                                                           |
| Edge route guard                  | `features/auth/middleware/routeGuard.ts`                                                                  |
| Backend JWT verification          | `apps/api/src/modules/auth/auth.plugin.ts`                                                                |
| CASL permissions                  | rules: `@shared/config` `permissions/memberRules.ts`; abilities: `modules/auth/permission.ts` (both apps) |

Authorization mirrors the backend with CASL (`@casl/react`, `src/lib/casl.ts`, `PermissionProvider`).

**Environment variables — build once, deploy many.** `src/config/env.server.ts` uses `@t3-oss/env-core` — every variable is a **server-only** runtime value read from `process.env`, matching the backend's `env.ts` pattern. **Never add a `VITE_*` variable or read `import.meta.env` for config**: Vite inlines those into the JS bundle at build time, which permanently binds one built Docker image to a single environment and breaks promoting the same image from dev to prod unchanged. If the browser genuinely needs a config value at runtime (e.g. the Sentry DSN), expose it through a runtime endpoint instead — see `routes/api/config.ts` (a thin server route) and its consumer `src/instrument.client.ts` (fetches it client-side, initializes lazily). Client code needing the app's own origin uses same-origin relative paths (`/api/...`), never an absolute base URL from env. Components render on both server and client, so they must never read `env` (it throws in the browser) — pass values down from a server function instead.

UI is shadcn/ui + Tailwind CSS 4. Import alias is `@/*` → `src/*`.

**TanStack libraries (adopted, being phased in).** New code uses the TanStack library for each job instead of a hand-rolled or third-party equivalent: Query for server state (loaders prime it for first paint), Table + Virtual for data grids, Form for forms, Hotkeys for keyboard shortcuts, Store for the little global UI state (`features/error/stores/errorStore.ts`; server state never goes in a store), Pacer for debounce/throttle, Devtools in dev only (`TanStackDevtools` with the Query and Router panels in `__root.tsx`; `@tanstack/devtools-vite` strips it from production builds). Not adopted: TanStack AI (the AI pipeline is Mastra, below), DB. Install only versions older than `bunfig.toml`'s `minimumReleaseAge`, pinned exactly. `ky` stays as the HTTP transport under Query: Query caches, it doesn't fetch, and the server client's hook order (ID token before SigV4) lives in ky hooks.

## AI pipeline (planned)

Classification and later agent features run in the worker Lambda (consumer of the SQS classification queue) as **Mastra** workflows/agents. Models come through the **Vercel AI SDK** Bedrock provider (`@ai-sdk/amazon-bedrock`) with the Lambda's IAM role — no API keys, prompts stay in the account. The proposal is a Zod schema in `@shared/config`, passed as Mastra structured output. Model output never writes to the ledger: it lands as a proposal for human review. Any Mastra memory/storage holding client data carries `orgId` scoping like every other store.

## Shared packages

- **`@shared/config`** — single source of truth for request/response shapes. Schemas live in `src/schemas/*.model.ts` and are imported by both apps for validation and types. Add new validation here, not in an app.
- **`@shared/neon`** — exports a singleton `prisma` client (`src/client.ts`) using the Neon serverless adapter (WebSocket via `ws`). Schema is `prisma/schema.prisma`; generated client is git-ignored and produced by `db:generate`. Neon's `build` task in `shared/neon/vite.config.ts` runs `generate` first, then `vp pack`, so building the package regenerates it.

## Infra & deploy

- `infra/` — `bootstrap/`, `backends/`, `vars/`, `modules/`. Deployment topology (CloudFront → TanStack Start BFF + S3 + Elysia Lambda + Cognito + Neon), the cache behaviors and the Lambda IAM guard are owned by `.claude/rules/infra.md`'s **Deployment topology** section — read it before changing any of them.
- Both apps ship a `Dockerfile` and `vercel.json`; backend deploys as a Lambda container image via CodeDeploy blue/green (see architecture doc).
