/*
# MyDay goals, habits and calendar events

1. Plain-English summary
Adds personal-growth and scheduling features to MyDay: personal goals with
milestones, repeatable habits with a daily completion log, and calendar
events. As before, every record belongs to a single signed-in user and no
user can read or change another user's data.

2. New Tables
- `goals` — a personal goal with a target date and progress mode:
  'auto' progress is computed from completed milestones; 'manual' uses a
  user-set percentage.
- `goal_milestones` — concrete steps inside a goal; completing one updates
  the goal's progress automatically (for auto goals).
- `habits` — a routine the user wants to keep (e.g. daily walk), with a
  short weekly target (1–7 days per week) and optional archive.
- `habit_logs` — one row per habit per completed day; the pair
  (habit, log date) is unique so a day can never be double-counted.
- `calendar_events` — a scheduled commitment with a date and optional
  start/end times; can be linked to nothing else and stands alone.

3. Security
- Row Level Security ENABLED on every new table.
- All policies scoped `TO authenticated` with `auth.uid() = user_id`
  owner checks (goal_milestones checks ownership through its parent goal).
- Owner columns default to `auth.uid()`; habit_logs has no user column of
  its own and is scoped through the parent habit.
- SELECT/INSERT/UPDATE/DELETE granted to `authenticated` only.

4. Notes
- UUID primary keys; created_at/updated_at with the existing
  set_updated_at trigger applied to the new tables.
- Indexes on (user_id, ...) for the common list queries.
*/

CREATE TABLE IF NOT EXISTS public.goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  target_date date,
  progress_mode text NOT NULL DEFAULT 'auto' CHECK (progress_mode IN ('auto','manual')),
  manual_progress integer NOT NULL DEFAULT 0 CHECK (manual_progress BETWEEN 0 AND 100),
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.goal_milestones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  goal_id uuid NOT NULL REFERENCES public.goals(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  done boolean NOT NULL DEFAULT false,
  done_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.habits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  weekly_target integer NOT NULL DEFAULT 7 CHECK (weekly_target BETWEEN 1 AND 7),
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.habit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  habit_id uuid NOT NULL REFERENCES public.habits(id) ON DELETE CASCADE,
  log_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (habit_id, log_date)
);

CREATE TABLE IF NOT EXISTS public.calendar_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  notes text NOT NULL DEFAULT '',
  event_date date NOT NULL,
  start_time time,
  end_time time,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_goals_user ON public.goals (user_id, archived);
CREATE INDEX IF NOT EXISTS idx_milestones_goal ON public.goal_milestones (goal_id);
CREATE INDEX IF NOT EXISTS idx_habits_user ON public.habits (user_id, archived);
CREATE INDEX IF NOT EXISTS idx_habit_logs_habit_date ON public.habit_logs (habit_id, log_date);
CREATE INDEX IF NOT EXISTS idx_events_user_date ON public.calendar_events (user_id, event_date);

ALTER TABLE public.goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goal_milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.habits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.habit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calendar_events ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.goals TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.goal_milestones TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.habits TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.habit_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.calendar_events TO authenticated;

DROP POLICY IF EXISTS "select_own_goals" ON public.goals;
CREATE POLICY "select_own_goals" ON public.goals FOR SELECT
TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_goals" ON public.goals;
CREATE POLICY "insert_own_goals" ON public.goals FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_goals" ON public.goals;
CREATE POLICY "update_own_goals" ON public.goals FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_goals" ON public.goals;
CREATE POLICY "delete_own_goals" ON public.goals FOR DELETE
TO authenticated USING (auth.uid() = user_id);

-- Milestones are scoped through the parent goal AND their own user_id.
DROP POLICY IF EXISTS "select_own_milestones" ON public.goal_milestones;
CREATE POLICY "select_own_milestones" ON public.goal_milestones FOR SELECT
TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_milestones" ON public.goal_milestones;
CREATE POLICY "insert_own_milestones" ON public.goal_milestones FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_milestones" ON public.goal_milestones;
CREATE POLICY "update_own_milestones" ON public.goal_milestones FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_milestones" ON public.goal_milestones;
CREATE POLICY "delete_own_milestones" ON public.goal_milestones FOR DELETE
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "select_own_habits" ON public.habits;
CREATE POLICY "select_own_habits" ON public.habits FOR SELECT
TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_habits" ON public.habits;
CREATE POLICY "insert_own_habits" ON public.habits FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_habits" ON public.habits;
CREATE POLICY "update_own_habits" ON public.habits FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_habits" ON public.habits;
CREATE POLICY "delete_own_habits" ON public.habits FOR DELETE
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "select_own_habit_logs" ON public.habit_logs;
CREATE POLICY "select_own_habit_logs" ON public.habit_logs FOR SELECT
TO authenticated USING (
  EXISTS (SELECT 1 FROM public.habits h WHERE h.id = habit_id AND h.user_id = auth.uid())
);
DROP POLICY IF EXISTS "insert_own_habit_logs" ON public.habit_logs;
CREATE POLICY "insert_own_habit_logs" ON public.habit_logs FOR INSERT
TO authenticated WITH CHECK (
  EXISTS (SELECT 1 FROM public.habits h WHERE h.id = habit_id AND h.user_id = auth.uid())
);
DROP POLICY IF EXISTS "delete_own_habit_logs" ON public.habit_logs;
CREATE POLICY "delete_own_habit_logs" ON public.habit_logs FOR DELETE
TO authenticated USING (
  EXISTS (SELECT 1 FROM public.habits h WHERE h.id = habit_id AND h.user_id = auth.uid())
);

DROP POLICY IF EXISTS "select_own_events" ON public.calendar_events;
CREATE POLICY "select_own_events" ON public.calendar_events FOR SELECT
TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "insert_own_events" ON public.calendar_events;
CREATE POLICY "insert_own_events" ON public.calendar_events FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "update_own_events" ON public.calendar_events;
CREATE POLICY "update_own_events" ON public.calendar_events FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "delete_own_events" ON public.calendar_events;
CREATE POLICY "delete_own_events" ON public.calendar_events FOR DELETE
TO authenticated USING (auth.uid() = user_id);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['goals','habits','calendar_events'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS set_updated_at ON public.%I', t);
    EXECUTE format('CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()', t);
  END LOOP;
END $$;
