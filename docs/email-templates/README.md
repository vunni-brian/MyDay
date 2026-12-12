# Supabase email templates

Ready-to-paste templates for **Supabase Dashboard → Authentication → Email Templates**.
Supabase's built-in templates can't be changed from code — they live server-side.

| Dashboard template | Subject | HTML file | Text file |
|---|---|---|---|
| Password reset | `MyDay: Reset your password` | `password-reset.html` | `password-reset.txt` |
| Confirm signup | `Confirm your MyDay email` | `confirmation.html` | `confirmation.txt` |

## Before pasting into production

1. **Logo URL**: replace `https://YOUR-DOMAIN/logo.png` in the HTML files with your
   deployed site URL (the logo is served from `apps/web/public/logo.png`), or delete
   the `<img>` line. `localhost` URLs won't load in other people's inboxes.
2. **Keep the variables**: `{{ .ConfirmationURL }}` must stay exactly as written —
   Supabase replaces it with the real single-use link.
3. **Sender name**: templates don't control the From header. To replace
   "Supabase Auth", enable custom SMTP under **Authentication → Emails → SMTP Settings**
   (see `docs/SECURITY.md`).
4. **Preview text**: each HTML file starts with a hidden preview line, so Gmail's
   snippet shows that instead of repeating the subject.

## Test

After saving, request a password reset from the app's sign-in screen
("Forgot password?") and check the email — subject, logo, and link — before telling users.
