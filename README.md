# Folio Sub Ledger

A multi-tenant crypto sub-ledger for accounting firms: AI-classified transactions with supporting evidence, reconciliation against sources, and FIFO cost basis. Bun workspace monorepo on Vite+ and TypeScript. The product roadmap is in [docs/product/roadmap.md](docs/product/roadmap.md).

## Tech Stack

### Runtime & Build Tools

- **[Bun](https://bun.sh/)** - Fast all-in-one JavaScript runtime and package manager
- **[Vite+](https://viteplus.dev/)** - Unified toolchain (`vp`): Vite, Vitest, oxlint, oxfmt, the Vite Task runner and git hooks
- **[TypeScript](https://www.typescriptlang.org/)** - Type-safe JavaScript

### Backend

- **[Elysia](https://elysiajs.com/)** - Fast and ergonomic web framework for Bun
- **[Prisma](https://www.prisma.io/)** - Type-safe ORM with Neon adapter
- **[Zod](https://zod.dev/)** - TypeScript-first schema validation

### Frontend

- **[TanStack Start](https://tanstack.com/start)** - Full-stack React framework (TanStack Router, Vite, Nitro SSR)
- **[React](https://react.dev/)** - UI library
- **[Tailwind CSS](https://tailwindcss.com/)** - Utility-first CSS framework
- **[shadcn/ui](https://ui.shadcn.com/)** - Re-usable component library
- **[TanStack Query](https://tanstack.com/query)** - Server state; route loaders prime it, `ky` is the HTTP transport underneath
- **[TanStack Table](https://tanstack.com/table)** + **[Virtual](https://tanstack.com/virtual)** - Headless data grids and virtualized lists _(adopted, being phased in)_
- **[TanStack Form](https://tanstack.com/form)** - Type-safe forms with Zod schemas from `@shared/config`
- **[TanStack Hotkeys](https://tanstack.com/hotkeys)** / **[Pacer](https://tanstack.com/pacer)** / **[Devtools](https://tanstack.com/devtools)** - Keyboard shortcuts, debouncing, dev panel _(adopted, being phased in)_
- **[Zustand](https://zustand-demo.pmnd.rs/)** - State management

### AI _(planned)_

- **[Mastra](https://mastra.ai/)** - TypeScript framework for AI workflows, agents and evals (runs in the classification worker)
- **[Vercel AI SDK](https://ai-sdk.dev/)** + **[Amazon Bedrock](https://aws.amazon.com/bedrock/)** - Model layer under Mastra; IAM-role credentials, prompts stay in the AWS account

### Database & Caching

- **[Neon](https://neon.tech/)** - Serverless PostgreSQL

### Authorization & Storage

- **[CASL](https://casl.js.org/)** - Isomorphic authorization library
- **[AWS S3](https://aws.amazon.com/s3/)** - Object storage for file uploads

### Code Quality

- **[oxc](https://oxc.rs/)** (oxlint + oxfmt, bundled in Vite+) - Fast linter and formatter
- **[hadolint](https://github.com/hadolint/hadolint)** - Dockerfile linter (best-practice + security rules), in the pre-commit hook and in CI
- **[gitleaks](https://github.com/gitleaks/gitleaks)** - Secret scanning, in the pre-commit hook and in CI
- **[react-doctor](https://github.com/millionco/react-doctor)** - React health scanner; new errors fail the PR in CI
- **Git hooks** - `.vite-hooks/`, run by Vite+ (pre-commit runs `vp check --fix`, hadolint, `terraform fmt` and gitleaks on staged files)
- **[fallow](https://docs.fallow.tools/)** - Static analysis for unused code, duplication, complexity, and architecture drift
- **[sonarqube](https://docs.sonarsource.com)** - Continuous inspection platform used to automate code reviews and detect bugs, security vulnerabilities, and code smell

## Prerequisites

In addition to [Bun](https://bun.sh/), this repo uses [graphify](https://github.com/safishamsi/graphify) to maintain a persistent codebase knowledge graph for AI-assisted development.

**One-time setup** (requires Python 3.10+ and [`uv`](https://docs.astral.sh/uv/getting-started/installation/)):

```bash
bun run graphify:install   # install graphify via uv
bun run graphify:build     # generate graphify-out/ (uses graphify update — no API key needed)
```

After this, the graph rebuilds automatically after every commit via the `.vite-hooks/post-commit` hook. `graphify-out/` is gitignored (not committed), so run `bun run graphify:build` once after cloning to generate it.

> If `bun run graphify:build` prompts for an API key or errors on Markdown files, add `docs/` to `.graphifyignore` and re-run.

## Codebase Atlas

An isometric map of the whole repo: 34 subsystems as city blocks, each sized by its measured
line count, wired together by the calls and data that actually flow between them. Click any
block for what it does and how it's built, go inside the big ones for their breakdown, or play
one of three end-to-end traces — publishing a post with an image, signing in, and shipping a
release to production.

It is a single self-contained file, so open
[`docs/atlas/atlas.html`](docs/atlas/atlas.html) straight in a browser, or serve it with:

```bash
bun run atlas    # http://localhost:8731/atlas.html
```

Every number on the page is measured from the working tree, not estimated. See
[docs/atlas/README.md](docs/atlas/README.md) for how it was measured and how to refresh it as
the code changes.

## Workspace Structure

> This is a high-level summary. Internal architecture (module layout, auth flow, error handling, BFF data flow) is documented for contributors in `.claude/rules/architecture.md`. For a visual overview, see the [Codebase Atlas](#codebase-atlas) above.

## Monorepo Features

- **Shared dependencies** - Common packages reused across apps
- **Incremental builds** - Only rebuild what changed
- **Parallel execution** - Run tasks across packages simultaneously
- **Type safety** - End-to-end TypeScript support
- **Code sharing** - Share schemas, types, and utilities

### Apps (`apps/`)

#### `api`

RESTful API built with Elysia and Bun runtime.

**Features:**

- User account management
- S3 presigned URL generation for image uploads, and an image proxy
- Cognito JWT authentication and CASL-based authorization
- Zod validation at the route boundary (failures return 400 with per-field errors)
- OpenAPI/Swagger documentation

**Tech:** Elysia, Prisma, CASL, neverthrow, AWS SDK

#### `web`

Full-stack TanStack Start application (BFF in front of the Elysia API) with authentication and file uploads.

**Features:**

- OIDC authentication with Cognito
- Role-based authorization with CASL
- S3 file uploads with presigned URLs
- Transactional emails with Resend
- Error monitoring with Sentry

**Tech:** TanStack Start 1, Vite 8, React 19 (TanStack Redact runtime), TanStack Query, TanStack Form, ky, CASL, Tailwind CSS 4, shadcn/ui, Zod, Zustand

### Shared Packages (`shared/`)

#### `@shared/config`

Shared configuration package containing Zod schemas, type definitions, and error constants.

**Exports:**

- User validation schemas
- Email validation utilities
- The API error response shape (`ErrorModel`) and standardized error definitions (NOT_FOUND, UNAUTHORIZED, etc.)
- Cognito group constants

#### `@shared/neon`

Prisma client configured for Neon serverless PostgreSQL.

**Features:**

- Neon serverless adapter with connection pooling
- WebSocket support for real-time capabilities
- Global singleton pattern
- Database migration and seeding scripts

#### `@shared/typescript-config`

Shared TypeScript configurations used across the monorepo.

## Getting Started

### Prerequisites

- **Bun** 1.4.2 (pinned in `.bun-version`)
- **Node.js** >= 24

### Installation

Install dependencies:

```bash
bun install
```

`bun install` also installs the git hooks (`vp config`, from the `prepare` script). It writes `core.hooksPath=.vite-hooks/_` into the repository's git config, which every worktree of the clone shares. Two consequences:

- A clone made before the move to Vite+ still has Lefthook's hooks in `.git/hooks`: run `bunx lefthook uninstall` once (from a pre-Vite+ checkout) before the first `bun install` on this version.
- Worktrees still on branches from before the move have no `.vite-hooks/`, so git finds no hooks there until they merge `main`.

### Development

Start all apps and packages in development mode:

```bash
bun run dev
```

Start a specific app:

```bash
bunx vp run api#dev
```

### Build

Build all apps and packages:

```bash
bun run build
```

Build a specific package:

```bash
bunx vp run @shared/neon#build
```

### Other scripts

Type checking, oxc formatting/linting, package-version syncing and update checks are all defined as scripts — see the root and per-package `package.json` for the full, authoritative list (e.g. `check-types`, `check-format`, `format`, `check-mismatches`, `sync-packages`).

## Environment Setup

Each package requiring environment variables includes an `.env.example` file:

- **`shared/neon`** - Requires `DATABASE_URL` for Neon PostgreSQL
- **`apps/api`** and **`apps/web`** - See app-specific `.env.example` for full configuration

Copy `.env.example` to `.env` in each package and fill in your credentials.

## Deployment

The app deploys to AWS (Lambda containers behind CloudFront) across two member
accounts (`dev`, `prod`) plus a shared-services account hosting the central
ECR registry and DNS apex zone. To bring up an environment from scratch —
prerequisites, GitHub variables/secrets, state-bucket bootstrap, and the first
applies — follow [**docs/runbook.md**](docs/runbook.md). The reference for how
the environments and pipelines work is
[docs/deployment-environments.md](docs/deployment-environments.md); the
underlying AWS architecture is drawn in [docs/diagrams/](docs/diagrams/) and
described under "Deployment topology" in `.claude/rules/infra.md`.

## AI-Driven Development

This repo ships with a [Claude Code](https://claude.com/claude-code) harness
for building features spec-first with an AI agent (`brainstorm → /spec` → `/plan` → `/implement` → `/qa`). New here? Start with
[**docs/ai-driven-development.md**](docs/ai-driven-development.md).
