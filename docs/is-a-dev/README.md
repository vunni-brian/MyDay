# Free email domain: myday.is-a.dev (root) + mail.myday.is-a.dev (mail)

Goal: a verified sending domain for SMTP → Supabase custom SMTP, so
**any** user can receive signup-confirmation and password-reset emails
(and template editing unlocks in Supabase — see `docs/email-templates/`).

## Lesson from PR #65393 (denied)

The first attempt registered `mydaymail.is-a.dev` as a **mail-only root**
subdomain. It was denied on 2026-12-17: root subdomains must be a
software-related *website* ("not a use case" for mail-only roots), but
the denial explicitly notes a **nested** subdomain may be used for
practically anything. So the compliant free structure is:

- **Root `myday.is-a.dev`** = the MyDay project website (URL record →
  the public, no-login preview at
  `https://my-day-nine-lake.vercel.app/preview` — the main app path is
  login-gated, which is why the first root PR (#66351) was denied on
  2026-12-20; the preview shows the screens without an account)
- **Nested `mail.myday.is-a.dev`** = the mail domain (Brevo DNS records)

Resend rejects public-suffix domains, so SMTP is **Brevo** (free tier,
300 emails/day), which accepted the subdomain setup earlier.

## Phase 1 — register the root website subdomain

Status: PR open in is-a-dev/register (`Register myday.is-a.dev`,
#66807), all checks green, awaiting maintainer merge. (Earlier attempt
#66351 pointed at the login-gated app root and was denied; #66807 points
at the public `/preview` page instead.)

- File: `domains/myday.json` (owner `vunni-brian`,
  `URL` → `https://my-day-nine-lake.vercel.app/preview`)

## Phase 2 — nested mail DNS records (after Phase 1 merges)

Add domain **`mail.myday.is-a.dev`** in Brevo (Senders & IP → Domains).
Its wizard values (confirmed by the account owner) are already filled
into the files in this folder:

| File in this folder | Record | Value |
|---|---|---|
| `mail.myday.json` | TXT (root of mail subdomain) | `brevo-code:efd32df0bb777b92a969fc079a376b57` |
| `brevo1._domainkey.mail.myday.json` | CNAME `brevo1._domainkey.mail` | `b1.mail-myday-is-a-dev.dkim.brevo.com` |
| `brevo2._domainkey.mail.myday.json` | CNAME `brevo2._domainkey.mail` | `b2.mail-myday-is-a-dev.dkim.brevo.com` |
| `_dmarc.mail.myday.json` | TXT `_dmarc.mail` | `v=DMARC1; p=none; rua=mailto:rua@dmarc.brevo.com` |

Open one PR from your fork adding those four files (template body:
`phase2-pr-body.md`). After merge, Brevo → domain → **Verify records /
Authenticate domain** (can take minutes–hours).

## Phase 3 — point Supabase at Brevo

1. Brevo → **SMTP & API → SMTP** → generate an **SMTP key** (secret —
   only for the Supabase form, never paste it in chat/git).
2. **Supabase → Authentication → Emails → SMTP Settings** → enable
   custom SMTP with:
   - Sender email: `noreply@mail.myday.is-a.dev`, Sender name: `MyDay`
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
