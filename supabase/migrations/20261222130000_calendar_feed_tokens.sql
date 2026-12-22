/*
# Calendar feed tokens

Adds a column to user_settings for a random per-user calendar-feed token.
The calendar endpoint authenticates solely with this token (anyone holding
it can read events), so the app treats it as a secret: it is only ever
shown to the signed-in owner in Settings, and regenerating it revokes the
old feed URL immediately.

RLS on user_settings already restricts rows to their owner
(`auth.uid() = id`), so no policy changes are needed.
*/

ALTER TABLE public.user_settings
  ADD COLUMN IF NOT EXISTS calendar_feed_token text;

CREATE UNIQUE INDEX IF NOT EXISTS user_settings_calendar_feed_token_idx
  ON public.user_settings (calendar_feed_token)
  WHERE calendar_feed_token IS NOT NULL;
