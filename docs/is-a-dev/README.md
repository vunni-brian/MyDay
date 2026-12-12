# Free email domain: mydaymail.is-a.dev

Goal: a verified sending domain for Resend → Supabase custom SMTP, so
**any** user can receive signup-confirmation and password-reset emails
(and template editing unlocks in Supabase — see `docs/email-templates/`).

`mydaymail.is-a.dev` was checked against the is-a.dev registry and was
available when these files were prepared. Registration is done by YOU via
GitHub pull requests (nobody can register it for you — it needs your
GitHub login; never share your password/token with anyone).

In every JSON file below, replace `YOUR-GITHUB-USERNAME` with your
GitHub username first.

## Phase 1 — register the subdomain (do this now)

1. Create/log in to a free GitHub account.
2. Open **github.com/is-a-dev/register** → **Fork**.
3. In your fork, create the file `domains/mydaymail.json` with the exact
   contents of `domains/mydaymail.json` in this folder.
4. Commit with a message like `Register mydaymail.is-a.dev`.
5. **Create pull request** (base: `is-a-dev/register` `main`, compare:
   your fork) and follow the PR template if one appears.
6. Wait for the merge notification (usually minutes to hours). Check
   `mydaymail.is-a.dev` resolves at is-a.dev's availability page.

## Phase 2 — add the Resend DNS records (after Phase 1 merges)

1. **resend.com → Domains → Add Domain** → enter `mydaymail.is-a.dev`.
2. Resend shows three records. Copy its **exact** values (do not rely on
   memory):
   - DKIM TXT for host `resend._domainkey` → paste the value into
     `domains/resend._domainkey.mydaymail.json`, replacing the
     `REPLACE_ME_…` placeholder.
   - SPF TXT for host `send` → already in `domains/send.mydaymail.json`;
     confirm it matches Resend's value character-for-character.
   - MX for host `send` → already in `domains/send.mydaymail.json`
     (`feedback-smtp.resend.com`, priority 10); confirm against Resend.
3. In your fork, add both updated files (`domains/send.mydaymail.json` and
   `domains/resend._domainkey.mydaymail.json`) and open **one** PR for both.
   (Nested subdomains can only be registered after the parent
   `mydaymail.is-a.dev` exists — that's why this is Phase 2.)
4. After merge, Resend → your domain → **Verify DNS**. It can take a few
   minutes to a few hours to propagate.

## Phase 3 — point Supabase at it

1. **Supabase → Authentication → Emails → SMTP Settings**: enable custom SMTP
   (Resend values: host `smtp.resend.com`, port `465`, username `resend`,
   password = your Resend API key) and set
   **Sender email** to `noreply@mydaymail.is-a.dev`, **Sender name** `MyDay`.
   Save.
2. **Templates** tab unlocks → paste the templates from
   `docs/email-templates/` (reset first, confirmation second).
3. Test with a second person's email (or any address that isn't yours)
   via the app's "Forgot password?".

## Caveats

- Free subdomains can be reclaimed by the provider; a paid domain is the
  long-term robust choice. Switching sender domain later in Resend +
  Supabase SMTP settings does not lose your templates.
- Mail from free subdomains may land in spam more often. Test with a few
  providers (Gmail/Outlook) before launch.
