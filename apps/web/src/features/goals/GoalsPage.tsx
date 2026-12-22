import { useState, useEffect, type FormEvent } from 'react';
import { supabase } from '@/services/supabase';
import { useAuth } from '@/app/providers/AuthProvider';
import type { Goal, GoalMilestone, ProgressMode } from '@/types';
import { formatDate, todayISO } from '@/lib/format';
import { EmptyState, Modal, PageLoader } from '@/components/ui';
import { Target, Plus, Trash2, Check, Circle, CalendarClock } from 'lucide-react';

export default function GoalsPage() {
  const { user } = useAuth();
  const [goals, setGoals] = useState<Goal[] | null>(null);
  const [milestones, setMilestones] = useState<GoalMilestone[] | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [openGoalId, setOpenGoalId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    load();
  }, [user]);

  async function load() {
    if (!user) return;
    const [{ data: g, error: ge }, { data: m, error: me }] = await Promise.all([
      supabase.from('goals').select('*').eq('archived', false).order('created_at', { ascending: false }),
      supabase.from('goal_milestones').select('*').order('created_at', { ascending: true }),
    ]);
    setGoals(ge ? [] : (g ?? []) as Goal[]);
    setMilestones(me ? [] : (m ?? []) as GoalMilestone[]);
  }

  async function removeGoal(g: Goal) {
    setGoals((prev) => prev?.filter((x) => x.id !== g.id) ?? prev);
    await supabase.from('goals').delete().eq('id', g.id);
  }

  const progressFor = (g: Goal) => {
    if (g.progress_mode === 'manual') return g.manual_progress;
    const mine = milestones?.filter((m) => m.goal_id === g.id) ?? [];
    if (mine.length === 0) return 0;
    return Math.round((mine.filter((m) => m.done).length / mine.length) * 100);
  };

  if (goals === null || milestones === null) return <PageLoader />;

  return (
    <div className="animate-fade-up">
      <div className="mb-5 flex justify-end">
        <button onClick={() => setModalOpen(true)} className="btn-primary">
          <Plus className="h-4 w-4" />
          New goal
        </button>
      </div>

      {goals.length === 0 ? (
        <EmptyState
          icon={<Target className="h-5 w-5" />}
          title="No goals yet"
          hint="Set a goal and break it into milestones to see steady progress."
        />
      ) : (
        <ul className="space-y-4">
          {goals.map((g) => {
            const pct = progressFor(g);
            const mine = milestones?.filter((m) => m.goal_id === g.id) ?? [];
            const isOpen = openGoalId === g.id;
            return (
              <li key={g.id} className="card px-4 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold text-charcoal-900">{g.title}</h3>
                    {g.description && <p className="mt-0.5 text-xs text-charcoal-400">{g.description}</p>}
                    <div className="mt-2 flex items-center gap-3">
                      {g.target_date && (
                        <span className="inline-flex items-center gap-1 text-xs text-charcoal-400">
                          <CalendarClock className="h-3 w-3" />
                          {formatDate(g.target_date)}
                        </span>
                      )}
                      <span className="text-xs text-charcoal-400">
                        {mine.filter((m) => m.done).length} of {mine.length} milestones
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => removeGoal(g)}
                    className="shrink-0 rounded-lg p-1.5 text-charcoal-300 hover:bg-red-50 hover:text-red-500"
                    title="Delete goal"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-3 flex items-center gap-3">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-cream-200">
                    <div className="h-full rounded-full bg-sage-500 transition-all duration-500" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="tabular text-xs font-semibold text-charcoal-600">{pct}%</span>
                </div>

                {mine.length > 0 && (
                  <button
                    onClick={() => setOpenGoalId(isOpen ? null : g.id)}
                    className="mt-3 text-xs font-medium text-sage-600 hover:text-sage-700"
                  >
                    {isOpen ? 'Hide milestones' : 'Show milestones'}
                  </button>
                )}

                {isOpen && (
                  <ul className="mt-3 space-y-2 border-t border-cream-200 pt-3">
                    {mine.map((m) => (
                      <MilestoneRow key={m.id} milestone={m} onToggle={load} />
                    ))}
                    <NewMilestone goalId={g.id} onAdded={load} />
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <GoalModal open={modalOpen} onClose={() => { setModalOpen(false); load(); }} />
    </div>
  );
}

function MilestoneRow({ milestone, onToggle }: { milestone: GoalMilestone; onToggle: () => void }) {
  const [done, setDone] = useState(milestone.done);
  async function toggle() {
    const next = !done;
    setDone(next);
    await supabase
      .from('goal_milestones')
      .update({ done: next, done_at: next ? new Date().toISOString() : null })
      .eq('id', milestone.id);
    onToggle();
  }
  return (
    <li className="flex items-center gap-2.5">
      <button onClick={toggle} className={done ? 'text-sage-600' : 'text-charcoal-300 hover:text-sage-500'}>
        {done ? (
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-sage-100"><Check className="h-3 w-3" /></span>
        ) : (
          <Circle className="h-4 w-4" />
        )}
      </button>
      <span className={`flex-1 text-sm ${done ? 'text-charcoal-400 line-through' : 'text-charcoal-800'}`}>{milestone.title}</span>
      <button
        onClick={async () => { await supabase.from('goal_milestones').delete().eq('id', milestone.id); onToggle(); }}
        className="rounded-lg p-1 text-charcoal-300 hover:bg-red-50 hover:text-red-500"
        title="Remove milestone"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </li>
  );
}

function NewMilestone({ goalId, onAdded }: { goalId: string; onAdded: () => void }) {
  const [title, setTitle] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    await supabase.from('goal_milestones').insert({ goal_id: goalId, title: title.trim() });
    setTitle('');
    onAdded();
  }
  return (
    <li>
      <form onSubmit={submit} className="flex gap-2">
        <input
          className="input flex-1 py-2 text-sm"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Add a milestone…"
        />
        <button type="submit" className="btn-secondary px-3 py-2"><Plus className="h-4 w-4" /></button>
      </form>
    </li>
  );
}

function GoalModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [mode, setMode] = useState<ProgressMode>('auto');
  const [manual, setManual] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) { setTitle(''); setDescription(''); setTargetDate(''); setMode('auto'); setManual(0); setError(null); }
  }, [open]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase.from('goals').insert({
      title: title.trim(),
      description: description.trim(),
      target_date: targetDate || null,
      progress_mode: mode,
      manual_progress: mode === 'manual' ? manual : 0,
    });
    setBusy(false);
    if (error) { setError('Could not save the goal. Please try again.'); return; }
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title="New goal">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="g-title">Goal</label>
          <input id="g-title" className="input" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Save for a plot of land" />
        </div>
        <div>
          <label className="label" htmlFor="g-desc">Why does this matter? (optional)</label>
          <textarea id="g-desc" className="input min-h-[72px] resize-y" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="g-date">Target date (optional)</label>
          <input id="g-date" className="input" type="date" min={todayISO()} value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="g-mode">Progress tracked by</label>
          <select id="g-mode" className="input" value={mode} onChange={(e) => setMode(e.target.value as ProgressMode)}>
            <option value="auto">Milestones I complete</option>
            <option value="manual">A percentage I set myself</option>
          </select>
        </div>
        {mode === 'manual' && (
          <div>
            <label className="label" htmlFor="g-manual">Current progress: {manual}%</label>
            <input id="g-manual" type="range" min={0} max={100} step={5} value={manual} onChange={(e) => setManual(Number(e.target.value))} className="w-full accent-sage-600" />
          </div>
        )}
        {error && <p className="rounded-xl bg-red-50 border border-red-100 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
        <button type="submit" className="btn-primary w-full" disabled={busy}>Create goal</button>
      </form>
    </Modal>
  );
}
