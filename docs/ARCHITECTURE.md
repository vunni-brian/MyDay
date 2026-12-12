# MyDay — Architecture

## Current shape (as built)

```
apps/web        React + Vite + Tailwind PWA (the product)
apps/api        Node HTTP API stub (health check only today)
packages/
  shared-types  Domain types shared by web/api
  shared-utils  Pure formatting/date helpers
  validation    Zod schemas (uuid, email, password, currency, pagination)
supabase/       Hosted migrations (canonical schema + RLS)
database/       Local Docker Postgres bootstrap + schema notes
infrastructure/ Deployment notes (compose, env)
docs/           This documentation set
```

### Web (`apps/web/src`)

- `app/` — application shell: `App.tsx` (session gate + screen routing by
  `PageKey`), `router/navigation.ts` (page keys), `providers/AuthProvider.tsx`
  (Supabase session/profile/settings context), `layouts/AppShell.tsx`
  (sidebar/bottom tabs + global Quick-add FAB), `AuthScreen`,
  `ResetPasswordScreen`, `MorePage`.
- `features/` — one folder per product area, each owning its screen(s):
  `dashboard` (Today), `activities` (Schedule + Calendar), `finance` (Money +
  transaction form), `tasks` (Plan), `journal`, `goals`, `habits`, `reports`,
  `settings` (Settings + data export), `ai-coach` (reserved, not built).
- `components/ui/` primitives (cards/buttons live in `styles/index.css`),
  `components/shared/` cross-feature components (Quick-add sheet).
- `services/supabase.ts` — the Supabase client. `lib/` — web-local helpers
  (money math in `money.ts`, offline queue in `offline.ts`, format re-exports).
- `hooks/` — shared React hooks (e.g. `useTodayISO`).
- Navigation is state-based (`PageKey` in `app/router/navigation.ts`), not
  URL routing; the password-recovery flow is detected via Supabase’s
  `PASSWORD_RECOVERY` auth event.

Data flows web → Supabase (Postgres + Auth) directly, guarded by Row Level
Security. Every table is owner-scoped (`auth.uid() = user_id`).

### API (`apps/api/src`)

Plain `node:http` server today: `server/app.ts` builds the handler,
`server/index.ts` binds the port, `server/config.ts` reads env.
`database/migrate.ts` applies `database/migrations/` to a local Postgres.
`modules/<area>/` folders are placeholders marking where feature APIs will
live if/when reads/writes move off direct Supabase access; `tests/` covers
the health endpoint.

### Packages

pnpm workspaces (`apps/*`, `packages/*`). Web depends on
`@myday/shared-types` and `@myday/shared-utils`; `src/types` and
`src/lib/format` re-export from them so call sites stay stable.

## Principles

- Wireframes before new screens: layouts live in
  `apps/web/public/wireframes/` and the UI follows them.
- No fake data: empty states guide the user instead of showing zeroes.
- Secrets only via env (see `.env.example` files); service-role keys never
  ship to the browser.
