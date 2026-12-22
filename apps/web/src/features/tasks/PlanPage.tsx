import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase } from '@/services/supabase';
import { updateOrQueue } from '@/lib/offline';
import { useAuth } from '@/app/providers/AuthProvider';
import type { Priority, Task } from '@/types';
import { formatDate } from '@/lib/format';
import { useTodayISO } from '@/hooks/useTodayISO';
import { EmptyState, Modal, PageLoader, SegTabs } from '@/components/ui';
import { CheckSquare, Plus, Check, Circle, Trash2, Search } from 'lucide-react';

type Segment = 'today' | 'upcoming' | 'all' | 'completed';

const PRIORITY_CHIP: Record<Priority, string> = {
  low: 'bg-pastel-sky text-charcoal-800',
  medium: 'bg-pastel-lemon text-charcoal-800',
  high: 'bg-pastel-pink text-charcoal-800',
};

function isoPlusDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function dueChipLabel(due: string, today: string): string {
  if (due === today) return 'Today';
  if (due === isoPlusDays(today, -1)) return 'Yesterday';
  if (due === isoPlusDays(today, 1)) return 'Tomorrow';
  const [y, m, d] = due.split('-').map(Number);
  const days = Math.round((new Date(y, m - 1, d).getTime() - new Date(today + 'T00:00').getTime()) / 86400000);
  if (days < 0) return `${-days}d ago`;
  return formatDate(due).replace(/,.*$/, '');
}

export default function PlanPage() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [segment, setSegment] = useState<Segment>('today');
  const [query, setQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | Priority>('all');
  const [detail, setDetail] = useState<Task | null>(null);
  const [creating, setCreating] = useState(false);
  const today = useTodayISO();

  useEffect(() => {
    if (!user) return;
    load();
  }, [user]);

  async function load() {
    const { data, error } = await supabase
      .from('tasks')
      .select('*')
      .order('due_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false });
    setTasks(error ? [] : (data ?? []) as Task[]);
  }

  async function toggle(t: Task) {
    const next = t.status === 'done' ? 'todo' : 'done';
    setTasks((prev) => prev?.map((x) => (x.id === t.id ? { ...x, status: next, completed_at: next === 'done' ? new Date().toISOString() : null } : x)) ?? prev);
    if (detail?.id === t.id) setDetail((d) => (d ? { ...d, status: next } : d));
    await updateOrQueue('tasks', {
      ...(t as unknown as Record<string, unknown>),
      status: next,
      completed_at: next === 'done' ? new Date().toISOString() : null,
    }, user?.id);
  }

  async function remove(t: Task) {
    setTasks((prev) => prev?.filter((x) => x.id !== t.id) ?? prev);
    setDetail(null);
    await supabase.from('tasks').delete().eq('id', t.id);
  }

  async function rescheduleAllCarried() {
    const carried = (tasks ?? []).filter((t) => t.status === 'todo' && t.due_date && t.due_date < today);
    if (carried.length === 0) return;
    setTasks((prev) => prev?.map((t) => (t.due_date && t.due_date < today && t.status === 'todo' ? { ...t, due_date: today } : t)) ?? prev);
    await supabase.from('tasks').update({ due_date: today }).eq('status', 'todo').lt('due_date', today);
  }

  const open = useMemo(() => (tasks ?? []).filter((t) => t.status === 'todo'), [tasks]);
  const done = useMemo(() => (tasks ?? []).filter((t) => t.status === 'done'), [tasks]);
  const carriedOver = useMemo(() => open.filter((t) => t.due_date && t.due_date < today), [open, today]);

  const matchesFilters = (t: Task) => {
    if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
    const q = query.trim().toLowerCase();
    return !q || t.title.toLowerCase().includes(q) || (t.notes ?? '').toLowerCase().includes(q);
  };

  const segmentTasks: Record<Segment, Task[]> = {
    today: open.filter((t) => t.due_date === today),
    upcoming: open.filter((t) => t.due_date && t.due_date > today),
    all: open,
    completed: done,
  };

  const emptyHints: Record<Segment, { title: string; hint: string }> = {
    today: { title: 'Nothing due today', hint: 'Tasks due today will appear here. Add one with the + button.' },
    upcoming: { title: 'Nothing coming up', hint: 'Future-dated tasks will appear here.' },
    all: { title: 'No open tasks', hint: 'Add a task to keep your day moving.' },
    completed: { title: 'Nothing completed yet', hint: 'Completed tasks will appear here.' },
  };

  function renderRow(t: Task) {
    const isDone = t.status === 'done';
    return (
      <li key={t.id} className="card group flex items-center gap-3.5 px-4 py-3.5">
        <button
          onClick={() => toggle(t)}
          aria-label={isDone ? `Reopen ${t.title}` : `Complete ${t.title}`}
          className={`-my-2 -ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${isDone ? 'text-sage-600' : 'text-charcoal-300 hover:text-sage-500'}`}
        >
          {isDone ? (
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-sage-100"><Check className="h-3.5 w-3.5" /></span>
          ) : (
            <Circle className="h-5 w-5" />
          )}
        </button>
        <button onClick={() => setDetail(t)} className="min-w-0 flex-1 text-left" aria-label={`Open ${t.title}`}>
          <p className={`truncate text-sm font-medium ${isDone ? 'text-charcoal-400 line-through' : 'text-charcoal-900'}`}>{t.title}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-medium capitalize ${PRIORITY_CHIP[t.priority]}`}>{t.priority}</span>
            {t.due_date && <span className="text-xs text-charcoal-400">{dueChipLabel(t.due_date, today)}</span>}
            {!t.due_date && <span className="text-xs text-charcoal-400">No due date</span>}
          </div>
        </button>
        <button
          onClick={() => remove(t)}
          className="shrink-0 rounded-lg p-1.5 text-charcoal-300 opacity-0 transition-all hover:bg-red-50 hover:text-red-500 group-hover:opacity-100"
          title="Delete task"
          aria-label={`Delete ${t.title}`}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </li>
    );
  }

  function renderGroup(title: string, list: Task[], headerAction?: React.ReactNode) {
    if (list.length === 0) return null;
    return (
      <section key={title}>
        <div className="mb-2.5 flex items-center gap-2">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.07em] text-charcoal-400">{title}</h2>
          <span className="flex-1" />
          {headerAction}
        </div>
        <ul className="space-y-2.5">{list.map(renderRow)}</ul>
      </section>
    );
  }

  const showCarried = (segment === 'today' || segment === 'all') && carriedOver.length > 0;
  const visibleInSegment = segmentTasks[segment].filter(matchesFilters);
  const visibleCarried = carriedOver.filter(matchesFilters);

  return (
    <div className="animate-fade-up mx-auto w-full max-w-2xl lg:max-w-4xl">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="font-display text-3xl uppercase leading-none tracking-tight text-charcoal-900 md:text-4xl">Plan</h1>
        <button onClick={() => setCreating(true)} className="btn-primary px-3 py-2 text-xs">
          <Plus className="h-3.5 w-3.5" /> New task
        </button>
      </div>

      <SegTabs
        ariaLabel="Task views"
        value={segment}
        onChange={setSegment}
        options={[
          { value: 'today', label: 'Today' },
          { value: 'upcoming', label: 'Upcoming' },
          { value: 'all', label: 'All' },
          { value: 'completed', label: 'Completed' },
        ]}
      />

      <div className="mb-5 mt-3 flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal-400" />
          <input className="input pl-10" placeholder="Search tasks…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search tasks" />
        </div>
        <select
          className="input w-32 shrink-0"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as 'all' | Priority)}
          aria-label="Filter by priority"
        >
          <option value="all">Priority</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
      </div>

      {tasks === null ? (
        <PageLoader />
      ) : (
        <div className="space-y-6">
          {showCarried && renderGroup(
            'Carried over',
            visibleCarried,
            <button onClick={rescheduleAllCarried} className="bg-primary px-3 py-1 text-[11px] font-semibold text-primary-foreground">
              Reschedule all to today
            </button>,
          )}

          {visibleInSegment.length === 0 && !showCarried ? (
            <EmptyState
              icon={<CheckSquare className="h-5 w-5" />}
              title={query || priorityFilter !== 'all' ? 'No tasks match your filters' : emptyHints[segment].title}
              hint={query || priorityFilter !== 'all' ? 'Try a different search or clear the priority filter.' : emptyHints[segment].hint}
            />
          ) : segment === 'all' ? (
            <>
              {renderGroup('Today', visibleInSegment.filter((t) => t.due_date === today))}
              {renderGroup('Upcoming', visibleInSegment.filter((t) => t.due_date && t.due_date > today))}
              {renderGroup('No due date', visibleInSegment.filter((t) => !t.due_date))}
              {visibleInSegment.length === 0 && showCarried && (
                <p className="text-center text-sm text-charcoal-400">All your open tasks were carried over — reschedule or complete them above.</p>
              )}
            </>
          ) : (
            renderGroup(segment === 'completed' ? 'Completed' : 'Today tasks', visibleInSegment)
          )}
        </div>
      )}

      <p className="mt-6 text-[11px] italic text-charcoal-400">
        Unfinished tasks are carried over, never shamed — move them to today in one tap.
      </p>

      <TaskModal
        open={detail !== null || creating}
        task={detail}
        onClose={() => {
          setDetail(null);
          setCreating(false);
        }}
        onSaved={load}
        onDelete={detail ? () => remove(detail) : undefined}
      />
    </div>
  );
}

function TaskModal({
  open,
  task,
  onClose,
  onSaved,
  onDelete,
}: {
  open: boolean;
  task: Task | null;
  onClose: () => void;
  onSaved: () => void;
  onDelete?: () => void;
}) {
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTitle(task?.title ?? '');
      setDueDate(task?.due_date ?? '');
      setPriority(task?.priority ?? 'medium');
      setNotes(task?.notes ?? '');
      setError(null);
    }
  }, [open, task]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const payload = { title: title.trim(), notes: notes.trim(), due_date: dueDate || null, priority };
    const { error } = task
      ? await supabase.from('tasks').update(payload).eq('id', task.id)
      : await supabase.from('tasks').insert(payload);
    setBusy(false);
    if (error) {
      setError('Could not save the task. Please try again.');
      return;
    }
    onSaved();
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title={task ? 'Task details' : 'New task'}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="pm-title">Task</label>
          <input id="pm-title" className="input" required autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Pay electricity bill" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="pm-due">Due date</label>
            <input id="pm-due" className="input" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="pm-priority">Priority</label>
            <select id="pm-priority" className="input" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="pm-notes">Notes (optional)</label>
          <textarea id="pm-notes" className="input min-h-[72px] resize-y" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        {error && <p className="rounded-xl border border-red-100 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
        <button type="submit" className="btn-primary w-full" disabled={busy}>
          {task ? 'Save changes' : 'Add task'}
        </button>
        {task && onDelete && (
          <button type="button" onClick={onDelete} className="w-full text-center text-sm font-medium text-red-500 hover:text-red-600">
            Delete task
          </button>
        )}
      </form>
    </Modal>
  );
}
