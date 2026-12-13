/*
# Fix goal_milestones ownership checks

Review finding: the insert/update policies on goal_milestones only checked
the row's own user_id, not that the referenced goal belongs to the caller.
A signed-in user could attach a milestone to another user's goal (the row
would be invisible to the victim under RLS, but it's still an integrity
hole). These replacements also require the parent goal to be owned by the
caller. SELECT/DELETE keep the simpler own-user_id check — a row you can
see/delete is already scoped to you.

Note: Postgres permissive policies combine with OR, so the old policies
must actually be dropped (by their real names: insert_own_milestones /
update_own_milestones from 20261211180012) — dropping non-existent names
would leave the weaker policy active alongside the stricter one.
*/

DROP POLICY IF EXISTS "insert_own_milestones" ON public.goal_milestones;
DROP POLICY IF EXISTS "update_own_milestones" ON public.goal_milestones;
-- Defensive: also clear the alternate names if a hand-run snippet created them.
DROP POLICY IF EXISTS "goal_milestones_insert" ON public.goal_milestones;
DROP POLICY IF EXISTS "goal_milestones_update" ON public.goal_milestones;

CREATE POLICY "insert_own_milestones" ON public.goal_milestones FOR INSERT
TO authenticated WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1 FROM public.goals g
    WHERE g.id = goal_milestones.goal_id AND g.user_id = auth.uid()
  )
);

CREATE POLICY "update_own_milestones" ON public.goal_milestones FOR UPDATE
TO authenticated USING (auth.uid() = user_id)
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1 FROM public.goals g
    WHERE g.id = goal_milestones.goal_id AND g.user_id = auth.uid()
  )
);
