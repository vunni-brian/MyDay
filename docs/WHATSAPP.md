# WhatsApp input (prototype)

Send commands to the MyDay WhatsApp number and they land in your account:

- `expense 12000 food` / `income 50000 salary` → money transaction (first active account)
- `task Pay rent tomorrow` (`today` also works) → task
- anything else (or `journal …`) → journal entry for today

## Architecture

```
WhatsApp (Meta Cloud API)
  → POST https://my-day-nine-lake.vercel.app/api/whatsapp   (Vercel function, api/whatsapp.ts)
  → verify X-Hub-Signature-256 (app secret) → look up whatsapp_links by phone
  → Supabase REST with service-role key (server-only) → insert row
  → reply in WhatsApp (free-form, within Meta's 24-hour window)
```

Linking is done in **MyDay → Settings → WhatsApp**: enter your number,
get a 6-digit code (stored hashed, expires in 10 minutes), send that code
alone to the MyDay WhatsApp number from that phone. One link per user and
per phone (`supabase/migrations/20261218130000_whatsapp_links.sql`).

## Meta setup (one-time, ~15 min)

1. **developers.facebook.com** → Create App (type: Business) → add the
   **WhatsApp** product.
2. WhatsApp → API Setup: note the **test sender number**, the
   **Phone number ID**, and generate an **access token** (for
   permanence, create a System User in Business Settings with
   `whatsapp_business_messaging` permission and mint a permanent token).
   App Settings → Basic → **App Secret** (needed for signature checks).
3. WhatsApp → Configuration → **Webhook**: Callback URL
   `https://my-day-nine-lake.vercel.app/api/whatsapp`, Verify token =
   any long random string you invent, Subscribe to `messages`.
4. Add your own phone number as a test recipient (WhatsApp → API Setup →
   Add phone number) and send a first message to the test sender.

## Environment variables (Vercel → Project Settings → Environment Variables)

Set these for **Production** (values never go in git or chat):

| Name | Where from |
|---|---|
| `WHATSAPP_VERIFY_TOKEN` | the string you invented in step 3 |
| `WHATSAPP_ACCESS_TOKEN` | Meta app WhatsApp access token |
| `WHATSAPP_PHONE_NUMBER_ID` | Meta app WhatsApp phone number ID |
| `WHATSAPP_APP_SECRET` | Meta app → Settings → Basic → App Secret |
| `SUPABASE_URL` | `https://couotmfbcatfdphniced.supabase.co` (already set) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API → `service_role` key (server-only secret) |

Also run migration `20261218130000_whatsapp_links.sql` in the Supabase
SQL Editor (Settings shows a setup hint until it exists).

## Limits & notes

- Replies are free-form only within **24 hours** of the user's last
  message; proactive reminders later need approved template messages
  (Meta charges per conversation beyond free tiers).
- Production sending to many users needs Meta business/app review;
  the test number route is for your own testing.
- The service-role key bypasses RLS — it must exist **only** in the
  Vercel function environment, never in client code or this repo.
- Dates use Africa/Kampala; amounts are in the first active account's
  currency; tasks default to medium priority.
