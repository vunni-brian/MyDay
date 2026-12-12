/*
# MyDay account deletion requests

A signed-in user can schedule deletion of their own account from Settings.
The row records when permanent deletion is scheduled (7-day grace period by
default, so accidental requests can be cancelled). The actual purge must be
performed by an administrator with the Supabase Auth Admin API / dashboard
(see docs/ACCOUNT-DELETION.md) — the client cannot delete auth users.

Security: Row Level Security is enabled and every policy is scoped to the
owning user (`auth.uid() = user_id`), matching the core tables.
*/

CREATE TABLE IF NOT EXISTS public.account_deletion_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'cancelled')),
  scheduled_for timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- At most one pending request per user.
CREATE UNIQUE INDEX IF NOT EXISTS account_deletion_requests_one_pending
  ON public.account_deletion_requests (user_id) WHERE status = 'pending';

ALTER TABLE public.account_deletion_requests ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.account_deletion_requests TO authenticated;

DROP POLICY IF EXISTS "select_own_deletion_request" ON public.account_deletion_requests;
CREATE POLICY "select_own_deletion_request" ON public.account_deletion_requests FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_deletion_request" ON public.account_deletion_requests;
CREATE POLICY "insert_own_deletion_request" ON public.account_deletion_requests FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_deletion_request" ON public.account_deletion_requests;
CREATE POLICY "update_own_deletion_request" ON public.account_deletion_requests FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_deletion_request" ON public.account_deletion_requests;
CREATE POLICY "delete_own_deletion_request" ON public.account_deletion_requests FOR DELETE
TO authenticated USING (auth.uid() = user_id);

DROP TRIGGER IF EXISTS set_deleted_request_updated_at ON public.account_deletion_requests;
CREATE TRIGGER set_deleted_request_updated_at BEFORE UPDATE ON public.account_deletion_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
