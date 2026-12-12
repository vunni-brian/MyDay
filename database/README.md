# Database

Two migration tracks, by design:

- `database/migrations/` — **local** Docker Postgres bootstrap, applied by
  `pnpm db:migrate` (`apps/api/src/database/migrate.ts`).
- `supabase/migrations/` — **hosted** Supabase schema (the one the web app
  uses via RLS). Apply new files there in the Supabase SQL editor or
  `supabase db push`; never edit an applied migration.

`schemas/` summarises the hosted tables; `seeds/` is reserved (no seed data yet).
