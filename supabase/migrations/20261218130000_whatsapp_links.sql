/*
# WhatsApp account links

Links a WhatsApp phone number to a MyDay user (one link per user, one
user per phone). Linking flow: the signed-in user registers their phone
in Settings and receives a short-lived 6-digit code (stored SHA-256
hashed); sending that code to the MyDay WhatsApp number from that phone
marks the row linked. The WhatsApp webhook (serverless function) then
acts on that user's rows with the service-role key, which bypasses RLS —
so these policies only matter for the user-facing Settings queries.

Security: Row Level Security enabled; every policy is owner-scoped
(`auth.uid() = user_id`).
*/

CREATE TABLE IF NOT EXISTS public.whatsapp_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  phone_e164 text NOT NULL UNIQUE,
  code_hash text,
  code_expires_at timestamptz,
  linked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.whatsapp_links ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.whatsapp_links TO authenticated;

DROP POLICY IF EXISTS "select_own_whatsapp_link" ON public.whatsapp_links;
CREATE POLICY "select_own_whatsapp_link" ON public.whatsapp_links FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_whatsapp_link" ON public.whatsapp_links;
CREATE POLICY "insert_own_whatsapp_link" ON public.whatsapp_links FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_whatsapp_link" ON public.whatsapp_links;
CREATE POLICY "update_own_whatsapp_link" ON public.whatsapp_links FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_whatsapp_link" ON public.whatsapp_links;
CREATE POLICY "delete_own_whatsapp_link" ON public.whatsapp_links FOR DELETE
TO authenticated USING (auth.uid() = user_id);

DROP TRIGGER IF EXISTS set_whatsapp_links_updated_at ON public.whatsapp_links;
CREATE TRIGGER set_whatsapp_links_updated_at BEFORE UPDATE ON public.whatsapp_links
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
