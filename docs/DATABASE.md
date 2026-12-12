# MyDay — Database

## Two tracks

| Track | Location | Used by |
|---|---|---|
| Hosted Supabase (canonical) | `supabase/migrations/` | Web app via `@supabase/supabase-js` + RLS |
| Local Docker Postgres | `database/migrations/` (bootstrap only) | `pnpm db:up` + `pnpm db:migrate` |

Never edit an applied migration in either track; add a new timestamped file.

## Hosted schema (Supabase)

All tables have Row Level Security enabled with owner-scoped policies
(`auth.uid() = user_id`; profile/settings use `id = auth.uid()`). Grants are
`authenticated`-only.

- Identity: `profiles`, `user_settings` (currency default `UGX`, timezone
  default `Africa/Kampala`).
- Daily life: `activities` (date + optional times, planned/done), `tasks`
  (due date, priority, todo/done), `calendar_events`.
- Journal: `journal_entries` (date, title, content, mood).
- Money: `financial_accounts` (cash/mobile money/bank/other, currency,
  opening balance, archived), `transaction_categories`,
  `transactions` (income/expense, amount > 0, currency).
  Balances are always **derived**: opening balance + signed transactions.
  Transfers are stored as a labelled pair (category `Transfer`) and excluded
  from income/expense totals so balances move without inflating them.
- Growth: `goals` + `goal_milestones`, `habits` + `habit_logs`.
- Account deletion: `account_deletion_requests` (pending/cancelled,
  7-day grace, one pending per user) — see `ACCOUNT-DELETION.md`.

`updated_at` is maintained by the `set_updated_at()` trigger function.

## Local track

`database/migrations/0000_bootstrap.sql` enables `pgcrypto`/`citext` and
creates the restricted `myday_app` role with default privileges.
`apps/api/src/database/migrate.ts` applies files in order, tracks them in
`schema_migrations`, and runs each in a transaction.

## Applying hosted migrations

The project is not linked in this repo, so apply new files manually:
Supabase Dashboard → SQL Editor → paste the migration → Run (or link the
Supabase CLI and `supabase db push`). Until applied, features depending on a
new table degrade gracefully with a setup hint (see account deletion).
