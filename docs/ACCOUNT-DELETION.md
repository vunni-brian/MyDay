# Account deletion (Supabase port of F-12)

Ported from `myday-changes-F10-F12.zip`, adapted to this project's Supabase
architecture (the zip's Fastify/Postgres auth stack is not used here).

## How it works in this app

1. In **Settings → Security → Delete account**, the user re-enters their
   password (re-authenticated with `signInWithPassword`) and a row is inserted
   into `public.account_deletion_requests` with `status = 'pending'` and
   `scheduled_for = now() + 7 days` (grace period).
2. The user can cancel any time before that date from the same panel
   (`status` becomes `'cancelled'`). Only one pending request per user is
   allowed (partial unique index).
3. Rows are private: Row Level Security limits every operation to the owner.

## Setup

Apply the migration in the Supabase SQL editor (or `supabase db push` if the
project is linked):

```
supabase/migrations/20261212120000_account_deletion_requests.sql
```

Until it is applied, the Settings panel shows a setup hint instead of failing.

## The purge step (manual/server-side by design)

The web client cannot delete Supabase Auth users — that needs the Admin API
with the `service_role` key, which must never ship in the browser. When
`scheduled_for` has passed for a `pending` request, an administrator purges:

- Supabase Dashboard → Authentication → Users → delete the user, **or**
- Admin API: `DELETE /auth/v1/admin/users/{id}` with the service-role key
  from a trusted server/cron job, then mark the request row `cancelled`
  (or delete it) to keep the queue tidy.

Deleting the Auth user cascades to `profiles`, `user_settings`, activities,
tasks, journal entries, accounts and transactions. A daily cron that lists
due `pending` requests and calls the Admin API is the recommended automation.
