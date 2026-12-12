# MyDay

Personal life-management platform: plan your day, keep tasks moving, track
money, journal privately, and build habits — in one calm web app.
See `docs/PRD.md` for the product summary.

## Structure

```
apps/
  web/            React + Vite + Tailwind app (Supabase-backed)
  api/            Node HTTP API (health check today; modules planned)
packages/
  shared-types/   Domain types shared by web and api
  shared-utils/   Pure formatting/date helpers
  validation/     Zod schemas shared by client and server
supabase/         Hosted Supabase migrations (RLS schema)
database/         Local Postgres bootstrap + schema notes
infrastructure/   Local infra notes (Docker Compose, env)
docs/             PRD, Architecture, Database, API, Security
```

The web app follows the wireframes in `apps/web/public/wireframes/`:
Today · Plan · Money · Journal · More, with a global Quick-add sheet.

## Prerequisites

Node 20+, pnpm 9+ (repo pins pnpm 12 via `packageManager`), Docker (only for
the local Postgres track).

## Run

```sh
cp apps/web/.env.example apps/web/.env   # set VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
pnpm install
pnpm dev          # web + api in parallel
```

Web: <http://localhost:5173> · API health: <http://localhost:3000/health>

Apply new hosted migrations (`supabase/migrations/`) in the Supabase SQL
Editor; local-only Postgres bootstrap is `pnpm db:up && pnpm db:migrate`.

## Checks

```sh
pnpm typecheck && pnpm lint && pnpm test
```

## Docs

- `docs/PRD.md` — product surfaces and what's not built yet
- `docs/ARCHITECTURE.md` — codebase layout and data flow
- `docs/DATABASE.md` — schema, RLS, balances, transfers
- `docs/API.md` — the current API surface
- `docs/SECURITY.md` — auth/session/secrets model
- `docs/ACCOUNT-DELETION.md` — deletion requests and the purge step
