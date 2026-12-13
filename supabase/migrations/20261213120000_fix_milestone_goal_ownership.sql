/*
# Fix goal_milestones ownership checks

Review finding: the insert/update policies on goal_milestones only checked
the row's own user_id, not that the referenced goal belongs to the caller.
A signed-in user could attach a milestone to another user's goal (the row
would be invisible to the victim under RLS, but it's still an integrity
hole). These replacements also require the parent goal to be owned by the
caller. SELECT/DELETE keep the simpler own-user_id check — a row you can
see/delete is already scoped to you.
*/

DROP POLICY IF EXISTS "insert_own_milestones" ON public.goal_milestones;
CREATE POLICY "insert_own_milestones" ON public.goal_milestones FOR INSERT
TO authenticated WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (SELECT 1 FROM public.goals g WHERE g.id = goal_id AND g.user_id = auth.uid())
);

DROP POLICY IF EXISTS "update_own_milestones" ON public.goal_milestones;
CREATE POLICY "update_own_milestones" ON public.goal_milestones FOR UPDATE
TO authenticated USING (auth.uid() = user_id)
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (SELECT 1 FROM public.goals g WHERE g.id = goal_id AND g.user_id = auth.uid())
);
