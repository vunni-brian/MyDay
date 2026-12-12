# Free email domain: mydaymail.is-a.dev

Goal: a verified sending domain for SMTP → Supabase custom SMTP, so
**any** user can receive signup-confirmation and password-reset emails
(and template editing unlocks in Supabase — see `docs/email-templates/`).

`mydaymail.is-a.dev` was checked against the is-a.dev registry and was
available when these files were prepared. Registration is done by YOU via
GitHub pull requests (nobody can register it for you — it needs your
GitHub login; never share your password/token with anyone).

> **Provider note:** Resend rejects public-suffix domains like
> `*.is-a.dev`, so this plan uses **Brevo** (free tier, 300 emails/day)
> for SMTP. If Brevo also rejects the domain, fall back to a cheap paid
> domain (~$1–3 first year) — the DNS-file pattern below stays the same.

## Phase 1 — register the subdomain

Status: PR open in is-a-dev/register (`Register mydaymail.is-a.dev`),
all checks green, awaiting maintainer merge.

1. Fork **github.com/is-a-dev/register**, add `domains/mydaymail.json`
   (owner `vunni-brian`, `URL` record to the MyDay repo, TXT placeholder),
   open the PR with the template filled in.
2. Wait for merge — `mydaymail.is-a.dev` then resolves in DNS.

## Phase 2 — add the Brevo DNS records (after Phase 1 merges)

1. **Brevo → Senders & IP → Domains → Add a domain** →
   enter `mydaymail.is-a.dev`. If Brevo rejects it as a free/public
   domain, stop and use a paid domain instead (same steps, your domain).
2. Brevo shows DNS records to add. Copy its **exact** values:
   - DKIM TXT for host `brevo._domainkey` → paste the value into
     `domains/brevo._domainkey.mydaymail.json`, replacing the
     `REPLACE_ME_…` placeholder.
   - SPF TXT for host `send` → already in `domains/send.mydaymail.json`;
     confirm it matches Brevo's value character-for-character.
   - MX for host `send` → already in `domains/send.mydaymail.json`
     (`feedback-smtp.brevo.com`, priority 10); confirm against Brevo.
3. In your fork, add both files from this folder's `domains/`
   (`send.mydaymail.json`, `brevo._domainkey.mydaymail.json`) and open
   **one** PR for both. (Nested subdomains can only be registered after
   the parent `mydaymail.is-a.dev` exists — that's why this is Phase 2.)
4. After merge, Brevo → domain → **Verify** (can take minutes–hours).

## Phase 3 — point Supabase at Brevo

1. Brevo → **SMTP & API → SMTP** → generate an **SMTP key** (secret —
   only for the Supabase form, never paste it in chat/git).
2. **Supabase → Authentication → Emails → SMTP Settings** → enable
   custom SMTP with:
   - Sender email: `noreply@mydaymail.is-a.dev`, Sender name: `MyDay`
   - Host: `smtp-relay.brevo.com`, Port: `587`
   - Username: your Brevo SMTP login (shown on Brevo's SMTP page)
   - Password: your Brevo SMTP key
   Save.
3. **Templates** tab unlocks → paste the templates from
   `docs/email-templates/` (reset first, confirmation second).
4. Test with a second person's email via the app's "Forgot password?".

## Caveats

- Free subdomains can be reclaimed by the provider; a paid domain is the
  long-term robust choice. Switching provider/domain later in
  Supabase SMTP settings does not lose your templates.
- Mail from free subdomains may land in spam more often. Test with a few
  providers (Gmail/Outlook) before launch.
