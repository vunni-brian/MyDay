import { useState, useEffect, type FormEvent } from 'react';
import { supabase } from '@/services/supabase';
import { useAuth } from '@/app/providers/AuthProvider';
import type { Habit, HabitLog } from '@/types';
import { todayISO } from '@/lib/format';
import { EmptyState, Modal, PageLoader } from '@/components/ui';
import { Repeat, Plus, Trash2, Flame } from 'lucide-react';

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function mondayOf(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  d.setDate(d.getDate() - (day === 0 ? 6 : day - 1));
  return d;
}

function isoOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function HabitsPage() {
  const { user } = useAuth();
  const [habits, setHabits] = useState<Habit[] | null>(null);
  const [logs, setLogs] = useState<HabitLog[] | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [weekStart] = useState(mondayOf(new Date()));

  useEffect(() => {
    if (!user) return;
    load();
  }, [user]);

  async function load() {
    if (!user) return;
    const [{ data: h, error: he }, { data: l, error: le }] = await Promise.all([
      supabase.from('habits').select('*').eq('archived', false).order('created_at', { ascending: true }),
      supabase.from('habit_logs').select('*').gte('log_date', isoOf(new Date(Date.now() - 366 * 86400000))),
    ]);
    setHabits(he ? [] : (h ?? []) as Habit[]);
    setLogs(le ? [] : (l ?? []) as HabitLog[]);
  }

  const weekDates: string[] = (() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(weekStart);
      d.setDate(d.getDate() + i);
      return isoOf(d);
    });
  })();

  async function toggle(habitId: string, date: string) {
    const existing = logs?.find((l) => l.habit_id === habitId && l.log_date === date);
    if (existing) {
      setLogs((prev) => prev?.filter((l) => l.id !== existing.id) ?? prev);
      await supabase.from('habit_logs').delete().eq('id', existing.id);
    } else {
      const { data } = await supabase.from('habit_logs').insert({ habit_id: habitId, log_date: date }).select().maybeSingle();
      if (data) setLogs((prev) => [...(prev ?? []), data as HabitLog]);
    }
  }

  async function removeHabit(h: Habit) {
    setHabits((prev) => prev?.filter((x) => x.id !== h.id) ?? prev);
    await supabase.from('habits').delete().eq('id', h.id);
  }

  function doneCount(habitId: string): number {
    return weekDates.filter((d) => logs?.some((l) => l.habit_id === habitId && l.log_date === d)).length;
  }

  function streak(habitId: string): number {
    const dates = new Set(logs?.filter((l) => l.habit_id === habitId).map((l) => l.log_date) ?? []);
    let streak = 0;
    const cursor = new Date();
    // allow today to be not yet done without breaking the streak
    if (!dates.has(isoOf(cursor))) cursor.setDate(cursor.getDate() - 1);
    while (dates.has(isoOf(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }

  function nextDayISO(iso: string): string {
    const dt = new Date(`${iso}T00:00`);
    dt.setDate(dt.getDate() + 1);
    return isoOf(dt);
  }

  function longestStreak(habitId: string): number {
    const dates = [...new Set(logs?.filter((l) => l.habit_id === habitId).map((l) => l.log_date) ?? [])].sort();
    let best = 0;
    let run = 0;
    let prev: string | null = null;
    for (const d of dates) {
      run = prev !== null && d === nextDayISO(prev) ? run + 1 : 1;
      best = Math.max(best, run);
      prev = d;
    }
    return best;
  }

  function completionRate30(habitId: string): number {
    const dates = new Set(logs?.filter((l) => l.habit_id === habitId).map((l) => l.log_date) ?? []);
    let done = 0;
    for (let i = 0; i < 30; i += 1) {
      const dt = new Date();
      dt.setDate(dt.getDate() - i);
      if (dates.has(isoOf(dt))) done += 1;
    }
    return Math.round((done / 30) * 100);
  }

  const today = todayISO();

  if (habits === null || logs === null) return <PageLoader />;

  return (
    <div className="animate-fade-up">
      <div className="mb-5 flex justify-end">
        <button onClick={() => setModalOpen(true)} className="btn-primary">
          <Plus className="h-4 w-4" />
          New habit
        </button>
      </div>

      {habits.length === 0 ? (
        <EmptyState
          icon={<Repeat className="h-5 w-5" />}
          title="No habits yet"
          hint="Add a routine you want to keep, like a morning walk or reading."
        />
      ) : (
        <ul className="space-y-3">
          {habits.map((h) => {
            const count = doneCount(h.id);
            const hitTarget = count >= h.weekly_target;
            const bestStreak = longestStreak(h.id);
            const rate30 = completionRate30(h.id);
            return (
              <li key={h.id} className="card group px-4 py-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate text-sm font-semibold text-charcoal-900">{h.name}</h3>
                      {streak(h.id) > 1 && (
                        <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-700">
                          <Flame className="h-3 w-3" />
                          {streak(h.id)}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-charcoal-400">
                      {count} of {h.weekly_target} this week {hitTarget && '· target reached'}
                    </p>
                    {bestStreak > 0 && (
                      <p className="mt-0.5 text-xs text-charcoal-400">
                        Best streak {bestStreak} day{bestStreak === 1 ? '' : 's'} · Last 30 days {rate30}%
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() => removeHabit(h)}
                    className="shrink-0 rounded-lg p-1.5 text-charcoal-300 opacity-0 transition-all hover:bg-red-50 hover:text-red-500 group-hover:opacity-100"
                    title="Delete habit"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-7 gap-1.5">
                  {weekDates.map((d, i) => {
                    const done = logs?.some((l) => l.habit_id === h.id && l.log_date === d);
                    const isToday = d === today;
                    const isFuture = d > today;
                    return (
                      <button
                        key={d}
                        disabled={isFuture}
                        onClick={() => toggle(h.id, d)}
                        className={`flex flex-col items-center gap-1 rounded-xl py-2 transition-all ${
                          done
                            ? 'bg-sage-600 text-white'
                            : isFuture
                              ? 'bg-cream-50 text-charcoal-300'
                              : 'bg-cream-100 text-charcoal-400 hover:bg-sage-100'
                        } ${isToday && !done ? 'ring-2 ring-sage-300' : ''}`}
                      >
                        <span className="text-[10px] font-medium">{DAY_LABELS[i]}</span>
                        <span className="text-[10px] tabular">{Number(d.slice(8))}</span>
                      </button>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <HabitModal open={modalOpen} onClose={() => { setModalOpen(false); load(); }} />
    </div>
  );
}

function HabitModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [name, setName] = useState('');
  const [target, setTarget] = useState(7);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) { setName(''); setTarget(7); setError(null); }
  }, [open]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase.from('habits').insert({ name: name.trim(), weekly_target: target });
    setBusy(false);
    if (error) { setError('Could not save the habit. Please try again.'); return; }
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title="New habit">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="h-name">Habit</label>
          <input id="h-name" className="input" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Morning walk" />
        </div>
        <div>
          <label className="label" htmlFor="h-target">Days per week: {target}</label>
          <input id="h-target" type="range" min={1} max={7} value={target} onChange={(e) => setTarget(Number(e.target.value))} className="w-full accent-sage-600" />
        </div>
        {error && <p className="rounded-xl bg-red-50 border border-red-100 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
        <button type="submit" className="btn-primary w-full" disabled={busy}>Add habit</button>
      </form>
    </Modal>
  );
}
