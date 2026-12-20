# MyDay — Security

## Model

- **Authentication**: Supabase Auth (email/password, plus Google OAuth via
  “Continue with Google” once enabled under Authentication → Providers →
  Google with a Google web OAuth client whose redirect URI is
  `https://couotmfbcatfdphniced.supabase.co/auth/v1/callback`; the client
  secret lives only in the Supabase dashboard). Confirmation and
  password-reset emails are sent by Supabase; reset links land in the app via
  the `PASSWORD_RECOVERY` event and must be exchanged immediately.
- **Authorization**: PostgreSQL Row Level Security on every user table.
  Policies are owner-scoped (`auth.uid() = user_id`); the API role is
  `authenticated` only. Clients can never read or write another user's rows.
- **Sessions**: changing a password via reset signs out *all* sessions
  (`scope: 'global'`). Users can also sign out everywhere from Settings.
  Changing the password while signed in re-authenticates with the current
  password first.
- **Account deletion**: password-confirmed scheduling with a 7-day grace
  period (`account_deletion_requests`). Permanent purge requires the
  service-role Admin API from a trusted job — never from the browser
  (see `ACCOUNT-DELETION.md`).

## Secrets and configuration

- Web uses only the public anon key (`VITE_SUPABASE_ANON_KEY`) — safe to ship
  because RLS is the boundary.
- The `service_role` key must never appear in client code, this repo, or logs.
- Local secrets live in `.env` files (git-ignored); see `.env.example`.
  Production database credentials must differ from the development defaults in
  `docker-compose.yml`.

## Reliability controls

- Offline writes carry stable client-generated UUIDs and flush with
  capped exponential backoff, so reconnect retries cannot duplicate rows.
- The WhatsApp webhook verifies Meta's HMAC signature and ignores
  repeated Meta message IDs within a serverless instance for 10 minutes.
  This is best-effort across instances; database-level idempotency would
  be stronger if WhatsApp becomes a primary production channel.

## Dashboard checks for the project owner

These require access to the Supabase/Vercel/Google account that owns the
project and cannot be completed from the repository:

1. Run Supabase **Security Advisor** and resolve RLS-disabled or
   always-true policy findings.
2. Confirm every user-data table has owner-scoped policies and no policy
   grants access to `anon`.
3. Review **Database → Backups** against the current Supabase plan;
   free-tier downloadable point-in-time backups may not be included.
4. Confirm Authentication URL Configuration contains only the intended
   production and localhost redirect URLs.
5. Enable MFA on the GitHub, Vercel, Supabase, and Google accounts.
6. Revoke any credential that was pasted into chat or another exposed
   location, then issue replacements only into the destination service.

## Data handling notes

- Journal text is private to the account. The journal editor drafts to
  `localStorage` on-device before syncing, so drafts never silently vanish.
- Audit-style details are not collected beyond Supabase Auth metadata.
- The AI coach is not built; no journal/finance data is sent to AI providers.

## Reporting

If you find a security issue, do not open a public issue with exploit details —
contact the maintainer privately with steps to reproduce.
