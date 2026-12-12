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
> for SMTP. Brevo accepted `mydaymail.is-a.dev` and issued the records
> below. If sending later fails verification, fall back to a cheap paid
> domain (~$1–3 first year) — the DNS-file pattern stays the same.

## Phase 1 — register the subdomain

Status: PR open in is-a-dev/register (`Register mydaymail.is-a.dev`),
all checks green, awaiting maintainer merge. The Brevo ownership TXT
(`brevo-code:…`) is already included in `domains/mydaymail.json` in that PR.

1. Fork **github.com/is-a-dev/register**, add `domains/mydaymail.json`
   (owner `vunni-brian`, `URL` record to the MyDay repo, TXT records),
   open the PR with the template filled in.
2. Wait for merge — `mydaymail.is-a.dev` then resolves in DNS.

## Phase 2 — add the Brevo DNS records (after Phase 1 merges)

Brevo's exact records for `mydaymail.is-a.dev` (from its domain wizard):

| File in this folder | Record | Value |
|---|---|---|
| `mydaymail.json` (root, Phase 1) | TXT `@` | `myday-mail`, `brevo-code:efd32df0bb777b92a969fc079a376b57` |
| `brevo1._domainkey.mydaymail.json` | CNAME `brevo1._domainkey` | `b1.mydaymail-is-a-dev.dkim.brevo.com` |
| `brevo2._domainkey.mydaymail.json` | CNAME `brevo2._domainkey` | `b2.mydaymail-is-a-dev.dkim.brevo.com` |
| `_dmarc.mydaymail.json` | TXT `_dmarc` | `v=DMARC1; p=none; rua=mailto:rua@dmarc.brevo.com` |

Brevo's wizard shows **no SPF/MX records needed** for this domain (it
aligns sending via DKIM CNAMEs). Nested subdomain files can only be
registered after the parent `mydaymail.is-a.dev` exists and is merged —
that's why this is Phase 2. Open one PR adding the three nested files,
wait for merge, then Brevo → domain → **Verify records** /
**Authenticate domain** (can take minutes–hours to propagate).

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
