# Schema summary

Canonical, hosted schema: `supabase/migrations/` (applied to Supabase).
Local Docker Postgres bootstrap: `database/migrations/0000_bootstrap.sql`
(extensions + the restricted `myday_app` role).

## Tables (all owner-scoped by Row Level Security, `auth.uid() = user_id`)

| Table | Purpose |
|---|---|
| `profiles` | Display name, avatar (id = auth user id) |
| `user_settings` | Default currency, timezone |
| `activities` | Daily activities (planned/done, optional times) |
| `tasks` | Tasks with due date, priority, todo/done |
| `journal_entries` | Private journal (date, title, content, mood) |
| `financial_accounts` | Cash / mobile money / bank / other, opening balance |
| `transaction_categories` | User-defined income/expense category names |
| `transactions` | Income/expense rows per account (transfers stored as a labelled pair) |
| `goals`, `goal_milestones` | Goals with milestone- or manual-tracked progress |
| `habits`, `habit_logs` | Weekly habits and daily check-ins |
| `calendar_events` | Calendar events by date |
| `account_deletion_requests` | Scheduled deletions with 7-day grace (pending/cancelled) |

See `docs/DATABASE.md` for how the two migration tracks fit together.
