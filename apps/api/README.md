# api

RESTful API built with Elysia and the Bun runtime. It serves the users resource and the image proxy; the ledger domain builds on them.

## Setup

1. Copy the environment file:

```bash
cp .env.example .env
```

2. Configure environment variables in `.env`:

```env
# AWS
AWS_REGION="us-east-1"
S3_BUCKET_NAME="your-bucket-name"

# Cognito (JWT verification)
COGNITO_CLIENT_ID=""
COGNITO_USERPOOL_ID=""

# Application
BACKEND_PORT="4000"
FRONTEND_URL="http://localhost:3000"
NODE_ENV="development"

# Database (local development only; Lambda builds it from the runtime secret)
DATABASE_URL="postgresql://folio_owner:<password>@<host>/folio?sslmode=require"

# Monitoring
SENTRY_DSN="your-sentry-dsn"
```

For `DATABASE_URL`, print the dev project's owner connection string with the [Neon CLI](https://neon.com/docs/reference/neon-cli). The project is `folio-sub-ledger-dev`; its ID is in the Neon console.

```bash
neon connection-string main --project-id <dev-project-id> --role-name folio_owner --database-name folio
```

Locally the API connects as `folio_owner`, and `db.run` still switches to `folio_app`, so row-level security applies. The deployed API never sees this password: it logs in as a runtime user whose password lives only in Secrets Manager.

## Development

Start the development server:

```bash
bun run dev
```

The server runs at `http://localhost:4000`

## Tests

Integration tests run against a real, dedicated Postgres database through Vitest. Start one and export its URL (never point it at the dev database):

```bash
docker run -d --rm --name folio-test-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=folio_test -p 5432:5432 postgres:19-alpine
export TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/folio_test
bunx vp run api#test   # from the repo root; builds @shared/* first
```

Use the Postgres major in `.postgres-version`. The run applies the Prisma migrations to `TEST_DATABASE_URL` first and truncates every table before each test. Like the deployed API, the app code under test logs in as the runtime user `folio_runtime_a`, which owns no table and can only become `folio_app`: `globalSetup` gives it a fixed test-only password, and `src/test/setup.ts` points the app's client at it (`runtimeDatabaseUrl`). Seeding, truncation and owner-level assertions use `ownerPrisma` (`src/test/db.ts`), which connects as the `TEST_DATABASE_URL` user. Without the variable, or when the database name doesn't end in `_test`, it aborts before running anything. Environments that block port 5432 can rely on the `PR Checks` CI run instead.

`bun run test:coverage` runs the same suite with V8 coverage and writes `coverage/lcov.info`; `PR Checks` runs it on every PR.

Tests live in a `__tests__/` folder next to the code they cover (e.g. `src/modules/users/__tests__/`). Shared test identities and seed helpers are in `src/test/`.

## API Documentation

Interactive API documentation is available via Swagger UI:

**Swagger UI**: `http://localhost:4000/api/v1/openapi`

The documentation provides:

- Complete endpoint reference with request/response schemas
- Interactive API testing interface
- Authentication requirements for each endpoint
- Request parameter validation rules

Requests that fail Zod validation return `400` with `{ error: { message, fields } }` (`ErrorModel` in `@shared/config`), so the web app can show each message on its form field.

### Available Endpoints

Organization routes act in one firm: send its id as `X-Org-Id`. Without it, a caller with one firm gets that firm and a caller with several gets 400.

#### Organizations

- `GET /api/v1/organizations` - List the caller's firms with their role in each (requires auth)
- `POST /api/v1/organizations` - Set up the caller's first firm (requires auth)
- `POST /api/v1/organizations/switch` - Record a firm switch for the audit log (requires auth)

#### Users

- `GET /api/v1/users` - List users (requires auth)
- `GET /api/v1/users/me` - Get the signed-in user (requires auth)
- `GET /api/v1/users/:id` - Get user by ID (requires auth)
- `GET /api/v1/users/presigned-url` - Get S3 presigned URL for an avatar upload (requires auth)
- `POST /api/v1/users` - Create a user (requires auth)
- `PUT /api/v1/users/me` - Update the signed-in user (requires auth)
- `PUT /api/v1/users/:id` - Update a user (requires auth)
- `DELETE /api/v1/users/me` - Leave the active firm; the sign-in account is deleted only with the last firm (requires auth)
- `DELETE /api/v1/users/:id` - Remove a member from the active firm; their sign-in account stays (requires auth)

#### Images

- `GET /api/v1/images/*` - Stream a public profile photo from S3 (keys under `account/` only; any other key returns 404)
