# MyDay — API

## What exists today

`apps/api` is a minimal `node:http` server (no framework yet):

| Endpoint | Response |
|---|---|
| `GET /health` | `200 {"status":"ok"}` |
| anything else | `404 {"error":{"code":"NOT_FOUND"}}` |

Run it with `pnpm --filter @myday/api run dev` (port `PORT`, default 3000).
Health behaviour is covered by `apps/api/src/tests/health.test.ts`.

## Where the real data API is

The web app reads/writes Supabase directly (Postgres + Auth) with Row Level
Security as the authorization boundary — there is no REST layer in front of
it today. Tables and rules are documented in `docs/DATABASE.md`.

## Planned shape

Feature modules under `apps/api/src/modules/` (auth, users, activities,
finance, tasks, journal, goals, habits, reports, ai) mark the intended
boundaries if/when server-side aggregation, jobs (e.g. the deletion purge),
or third-party integrations need a trusted backend. Until a module is built,
its README describes the current Supabase-based equivalent. Anything added
here must keep owner-scoping: a request may only touch its own user's rows.
