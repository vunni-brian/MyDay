/*
# Harden WhatsApp linking and transaction account ownership

1. WhatsApp links
   Authenticated clients may create/update only a pending link
   (phone + hashed one-time code). A BEFORE INSERT/UPDATE trigger forces
   `linked_at` to NULL for the `authenticated` role, so only a trusted
   server-side writer using the service role (the WhatsApp webhook, after
   the code is presented from the claimed phone) can mark a link verified.
   Existing rows that are marked linked while still carrying a code are
   reset to pending as a cleanup measure.

2. Transactions
   Replaces the transaction INSERT/UPDATE policies so the referenced
   financial account must belong to the caller and the transaction
   currency must match that account's currency. This prevents attaching a
   transaction to another user's account while using your own user_id in
   the transaction row.
*/

CREATE OR REPLACE FUNCTION public.prevent_authenticated_whatsapp_link_verified()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  jwt_claims text := current_setting('request.jwt.claims', true);
  request_role text;
BEGIN
  request_role := coalesce(
    auth.role(),
    CASE
      WHEN jwt_claims IS NOT NULL AND jwt_claims <> '' THEN (jwt_claims::jsonb ->> 'role')
      ELSE NULL
    END
  );

  IF request_role = 'authenticated' THEN
    NEW.linked_at := NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_authenticated_whatsapp_link_verified
  ON public.whatsapp_links;

CREATE TRIGGER prevent_authenticated_whatsapp_link_verified
BEFORE INSERT OR UPDATE ON public.whatsapp_links
FOR EACH ROW EXECUTE FUNCTION public.prevent_authenticated_whatsapp_link_verified();

-- Cleanup: a legitimately linked row has its code cleared by the webhook.
-- Rows that claim to be linked but still carry a code are returned to pending.
UPDATE public.whatsapp_links
SET linked_at = NULL
WHERE linked_at IS NOT NULL AND code_hash IS NOT NULL;

DROP POLICY IF EXISTS "insert_own_transactions" ON public.transactions;
CREATE POLICY "insert_own_transactions" ON public.transactions FOR INSERT
TO authenticated WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1
    FROM public.financial_accounts fa
    WHERE fa.id = transactions.account_id
      AND fa.user_id = auth.uid()
      AND fa.currency = transactions.currency
  )
);

DROP POLICY IF EXISTS "update_own_transactions" ON public.transactions;
CREATE POLICY "update_own_transactions" ON public.transactions FOR UPDATE
TO authenticated USING (auth.uid() = user_id)
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1
    FROM public.financial_accounts fa
    WHERE fa.id = transactions.account_id
      AND fa.user_id = auth.uid()
      AND fa.currency = transactions.currency
  )
);
