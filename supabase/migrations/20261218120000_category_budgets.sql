/*
# Category budgets

Optional monthly spending budgets per expense category, shown on the Money
screen against actual spending for the selected month. One budget per
(user, category, month, currency) — currencies are never converted, so a
budget is always denominated in the currency it is compared against.

Security: Row Level Security enabled; every policy is owner-scoped
(`auth.uid() = user_id`), matching the core tables.
*/

CREATE TABLE IF NOT EXISTS public.category_budgets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  category text NOT NULL,
  month_key text NOT NULL CHECK (month_key ~ '^\d{4}-\d{2}$'),
  amount numeric(16,2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL DEFAULT 'UGX',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, category, month_key, currency)
);

CREATE INDEX IF NOT EXISTS idx_category_budgets_user_month
  ON public.category_budgets (user_id, month_key);

ALTER TABLE public.category_budgets ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.category_budgets TO authenticated;

DROP POLICY IF EXISTS "select_own_category_budgets" ON public.category_budgets;
CREATE POLICY "select_own_category_budgets" ON public.category_budgets FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_category_budgets" ON public.category_budgets;
CREATE POLICY "insert_own_category_budgets" ON public.category_budgets FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_category_budgets" ON public.category_budgets;
CREATE POLICY "update_own_category_budgets" ON public.category_budgets FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_category_budgets" ON public.category_budgets;
CREATE POLICY "delete_own_category_budgets" ON public.category_budgets FOR DELETE
TO authenticated USING (auth.uid() = user_id);

DROP TRIGGER IF EXISTS set_category_budgets_updated_at ON public.category_budgets;
CREATE TRIGGER set_category_budgets_updated_at BEFORE UPDATE ON public.category_budgets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
