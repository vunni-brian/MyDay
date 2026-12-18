import { useEffect, useState, type ReactNode } from 'react';
import { supabase } from '@/services/supabase';
import { updateOrQueue } from '@/lib/offline';
import { useAuth } from '@/app/providers/AuthProvider';
import type { Activity, CalendarEvent, JournalEntry, Task, Transaction } from '@/types';
import { formatCompact, isTransfer } from '@/lib/money';
import { formatDate } from '@/lib/format';
import { useTodayISO } from '@/hooks/useTodayISO';
import { PageLoader } from '@/components/ui';
import type { PageKey } from '@/app/router/navigation';
import {
  ArrowRight, BookOpen, Check, ChevronDown, ChevronUp, Circle, EyeOff, ListChecks, MoonStar,
  RotateCcw, SlidersHorizontal, Wallet,
} from 'lucide-react';

type WidgetId = 'priorities' | 'tasks' | 'activities' | 'money' | 'insights' | 'upcoming' | 'journal' | 'reflection';

const WIDGET_LABELS: Record<WidgetId, string> = {
  priorities: "Today's priorities",
  tasks: 'Tasks due today',
  activities: 'Activities',
  money: 'Money',
  insights: 'Daily briefing',
  upcoming: 'Upcoming',
  journal: 'Recent journal',
  reflection: 'Evening reflection',
};

const DEFAULT_ORDER: WidgetId[] = ['priorities', 'tasks', 'activities', 'money', 'insights', 'upcoming', 'journal', 'reflection'];
const PREFS_KEY = 'myday:today-widgets:v1';

const REFLECTION_PROMPTS = [
  'What went better than expected today?',
  'What is one thing you can let go of tonight?',
  'Who made today easier, and did you tell them?',
  'What did today teach you about your time?',
  'Name one small win from today.',
  'What would tomorrow-you thank you for doing tonight?',
];

function loadPrefs(): { hidden: WidgetId[]; order: WidgetId[] } {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { hidden: [], order: DEFAULT_ORDER };
    const parsed = JSON.parse(raw) as { hidden?: WidgetId[]; order?: WidgetId[] };
    const order = DEFAULT_ORDER.filter((id) => (parsed.order ?? []).includes(id));
    for (const id of parsed.order ?? []) if (!order.includes(id)) order.push(id);
    for (const id of DEFAULT_ORDER) if (!order.includes(id)) order.push(id);
    return {
      hidden: (parsed.hidden ?? []).filter((id) => DEFAULT_ORDER.includes(id)),
      order,
    };
  } catch {
    return { hidden: [], order: DEFAULT_ORDER };
  }
}

function isoPlusDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function weekdayShort(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'short' });
}

export default function TodayPage({ onNavigate }: { onNavigate: (p: PageKey) => void }) {
  const { profile } = useAuth();
  const today = useTodayISO();

  const [activities, setActivities] = useState<Activity[] | null>(null);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [monthTx, setMonthTx] = useState<Transaction[] | null>(null);
  const [journal, setJournal] = useState<JournalEntry[] | null>(null);
  const [events, setEvents] = useState<CalendarEvent[] | null>(null);

  const [prefs, setPrefs] = useState(loadPrefs);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // storage unavailable — widgets still work for this session
    }
  }, [prefs]);

  useEffect(() => {
    (async () => {
      const weekAhead = isoPlusDays(today, 7);
      const [{ data: act }, { data: tsk }, { data: tx }, { data: jrn }, { data: ev }] = await Promise.all([
        supabase.from('activities').select('*').eq('activity_date', today).order('start_time', { ascending: true, nullsFirst: false }),
        supabase.from('tasks').select('*').eq('status', 'todo').order('due_date', { ascending: true, nullsFirst: false }),
        supabase.from('transactions').select('*').gte('occurred_on', `${today.slice(0, 7)}-01`).order('occurred_on', { ascending: false }),
        supabase.from('journal_entries').select('*').order('entry_date', { ascending: false }).order('created_at', { ascending: false }).limit(1),
        supabase.from('calendar_events').select('*').gte('event_date', today).lte('event_date', weekAhead).order('event_date', { ascending: true }),
      ]);
      setActivities((act ?? []) as Activity[]);
      setTasks((tsk ?? []) as Task[]);
      setMonthTx((tx ?? []) as Transaction[]);
      setJournal((jrn ?? []) as JournalEntry[]);
      setEvents((ev ?? []) as CalendarEvent[]);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (activities === null || tasks === null || monthTx === null || journal === null || events === null) {
    return <PageLoader />;
  }

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  })();
  const firstName = profile?.full_name?.split(' ')[0] ?? '';

  const priorityRank = { high: 0, medium: 1, low: 2 } as const;
  const dueByToday = tasks
    .filter((t) => t.due_date && t.due_date <= today)
    .sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority] || (a.due_date ?? '').localeCompare(b.due_date ?? ''));
  const priorities = (dueByToday.length > 0
    ? dueByToday
    : tasks.filter((t) => t.priority === 'high').sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'))
  ).slice(0, 3);
  const tasksToday = tasks.filter((t) => t.due_date === today);

  const realTx = monthTx.filter((t) => !isTransfer(t));
  const income = realTx.filter((t) => t.kind === 'income').reduce((s, t) => s + Number(t.amount), 0);
  const expense = realTx.filter((t) => t.kind === 'expense').reduce((s, t) => s + Number(t.amount), 0);
  const spentToday = realTx
    .filter((t) => t.kind === 'expense' && t.occurred_on === today)
    .reduce((s, t) => s + Number(t.amount), 0);

  const weekAhead = isoPlusDays(today, 7);
  const upcoming = [
    ...tasks
      .filter((t) => t.due_date && t.due_date > today && t.due_date <= weekAhead)
      .map((t) => ({ date: t.due_date as string, title: t.title })),
    ...events
      .filter((e) => e.event_date > today)
      .map((e) => ({ date: e.event_date, title: e.title })),
  ]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 4);

  const recentJournal = journal[0] ?? null;
  const showReflection = new Date().getHours() >= 18;

  // Rule-based daily briefing (no AI provider): derived only from the
  // user's own already-loaded data for this screen.
  const carriedCount = tasks.filter((t) => t.due_date && t.due_date < today).length;
  const doneActivities = activities.filter((a) => a.status === 'done').length;
  const insights: { icon: ReactNode; text: string }[] = [];
  if (carriedCount > 0) {
    insights.push({
      icon: <RotateCcw className="h-3.5 w-3.5" />,
      text: `${carriedCount} task${carriedCount === 1 ? '' : 's'} carried over — reschedule from Plan when ready.`,
    });
  } else if (tasksToday.length > 0) {
    insights.push({
      icon: <ListChecks className="h-3.5 w-3.5" />,
      text: `${tasksToday.length} task${tasksToday.length === 1 ? '' : 's'} due today.`,
    });
  }
  if (realTx.length > 0 && income > 0) {
    insights.push({
      icon: <Wallet className="h-3.5 w-3.5" />,
      text: expense > income
        ? `Spending is ${formatCompact(expense - income)} ahead of income this month.`
        : `You are ${formatCompact(income - expense)} ahead on money this month.`,
    });
  }
  if (activities.length > 0) {
    insights.push({
      icon: <Check className="h-3.5 w-3.5" />,
      text: `${doneActivities} of ${activities.length} activities done today.`,
    });
  }
  if (!recentJournal || recentJournal.entry_date !== today) {
    insights.push({
      icon: <BookOpen className="h-3.5 w-3.5" />,
      text: showReflection ? 'No journal entry yet today — a few lines tonight?' : 'No journal entry yet today.',
    });
  }
  const briefing = insights.slice(0, 3);
  const prompt = REFLECTION_PROMPTS[Math.floor(Date.now() / 86400000) % REFLECTION_PROMPTS.length];

  async function toggleTask(t: Task) {
    const next = t.status === 'done' ? 'todo' : 'done';
    setTasks((prev) => prev?.map((x) => (x.id === t.id ? { ...x, status: next } : x)) ?? prev);
    await updateOrQueue('tasks', {
      ...(t as unknown as Record<string, unknown>),
      status: next,
      completed_at: next === 'done' ? new Date().toISOString() : null,
    });
  }

  async function toggleActivity(a: Activity) {
    const next = a.status === 'done' ? 'planned' : 'done';
    setActivities((prev) => prev?.map((x) => (x.id === a.id ? { ...x, status: next } : x)) ?? prev);
    await updateOrQueue('activities', {
      ...(a as unknown as Record<string, unknown>),
      status: next,
    });
  }

  function moveWidget(id: WidgetId, delta: number) {
    setPrefs((p) => {
      const order = [...p.order];
      const i = order.indexOf(id);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= order.length) return p;
      [order[i], order[j]] = [order[j], order[i]];
      return { ...p, order };
    });
  }

  function setHidden(id: WidgetId, hidden: boolean) {
    setPrefs((p) => ({
      ...p,
      hidden: hidden ? [...new Set([...p.hidden, id])] : p.hidden.filter((x) => x !== id),
    }));
  }

  function widgetProps(id: WidgetId) {
    const visibleIndex = prefs.order.filter((x) => !prefs.hidden.includes(x)).indexOf(id);
    const visibleCount = prefs.order.filter((x) => !prefs.hidden.includes(x)).length;
    return {
      id,
      title: WIDGET_LABELS[id],
      editing,
      onHide: () => setHidden(id, true),
      onMoveUp: () => moveWidget(id, -1),
      onMoveDown: () => moveWidget(id, 1),
      canUp: visibleIndex > 0,
      canDown: visibleIndex >= 0 && visibleIndex < visibleCount - 1,
    };
  }

  function renderWidget(id: WidgetId): ReactNode {
    switch (id) {
      case 'priorities':
        return (
          <Widget key={id} {...widgetProps(id)}>
            {priorities.length === 0 ? (
              <GuidedEmpty text="No priorities yet. High-priority tasks due today will appear here — add one with the + button." />
            ) : (
              <ul className="space-y-3">
                {priorities.map((t) => (
                  <TaskRow key={t.id} task={t} onToggle={() => toggleTask(t)} />
                ))}
              </ul>
            )}
          </Widget>
        );
      case 'tasks':
        return (
          <Widget key={id} {...widgetProps(id)} action={{ label: 'Plan', onClick: () => onNavigate('plan') }}>
            {tasksToday.length === 0 ? (
              <GuidedEmpty text="Nothing due today. Enjoy the breathing room — or plan ahead with the + button." />
            ) : (
              <ul className="space-y-3">
                {tasksToday.map((t) => (
                  <TaskRow key={t.id} task={t} onToggle={() => toggleTask(t)} trailingChip="Today" />
                ))}
              </ul>
            )}
          </Widget>
        );
      case 'activities':
        return (
          <Widget key={id} {...widgetProps(id)} action={{ label: 'Schedule', onClick: () => onNavigate('myday') }}>
            {(activities ?? []).length === 0 ? (
              <GuidedEmpty text="Nothing planned yet — a calm day. Add an activity with the + button." />
            ) : (
              <>
                <div className="relative">
                  <span aria-hidden className="absolute bottom-2 left-[67px] top-3 w-px bg-cream-300" />
                  <ul className="space-y-4">
                    {(activities ?? []).map((a) => (
                      <li key={a.id} className="group relative flex items-start gap-3">
                        <span className="tabular w-11 shrink-0 pt-0.5 text-right text-xs text-charcoal-400">
                          {a.start_time ? a.start_time.slice(0, 5) : ''}
                        </span>
                        <button
                          onClick={() => toggleActivity(a)}
                          aria-label={a.status === 'done' ? 'Mark as planned' : 'Mark as done'}
                          className="relative z-10 -my-2.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
                        >
                          {a.status === 'done' ? (
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-sage-600 text-white ring-4 ring-white">
                              <Check className="h-3.5 w-3.5" />
                            </span>
                          ) : (
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-charcoal-300 ring-4 ring-white transition-colors group-hover:text-sage-500">
                              <Circle className="h-5 w-5" />
                            </span>
                          )}
                        </button>
                        <div className="min-w-0 flex-1 pt-0.5">
                          <p className={`truncate text-sm ${a.status === 'done' ? 'text-charcoal-400 line-through' : 'font-medium text-charcoal-800'}`}>
                            {a.title}
                          </p>
                          {(a.end_time || a.notes) && (
                            <p className="truncate text-xs text-charcoal-400">
                              {[a.end_time ? `until ${a.end_time.slice(0, 5)}` : '', a.notes].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
                <p className="mt-3 text-[11px] italic text-charcoal-400">Outlined = planned, filled = done</p>
              </>
            )}
          </Widget>
        );
      case 'insights':
        return (
          <Widget key={id} {...widgetProps(id)}>
            {briefing.length === 0 ? (
              <GuidedEmpty text="Your daily briefing will appear once you add tasks, money or activities." />
            ) : (
              <ul className="space-y-2.5">
                {briefing.map((ins, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sage-50 text-sage-600">
                      {ins.icon}
                    </span>
                    <p className="text-sm text-charcoal-700">{ins.text}</p>
                  </li>
                ))}
              </ul>
            )}
          </Widget>
        );
      case 'money':
        return (
          <Widget key={id} {...widgetProps(id)} action={{ label: 'Money', onClick: () => onNavigate('money') }}>
            {realTx.length === 0 ? (
              <GuidedEmpty text="No money recorded this month yet. Tap + to log your first expense in seconds." />
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <Stat label="Spent today" value={formatCompact(spentToday)} />
                <Stat label="This month" value={formatCompact(expense)} />
                <Stat label="Net flow" value={`${income - expense >= 0 ? '+' : '−'}${formatCompact(Math.abs(income - expense))}`} />
              </div>
            )}
          </Widget>
        );
      case 'upcoming':
        return (
          <Widget key={id} {...widgetProps(id)}>
            {upcoming.length === 0 ? (
              <GuidedEmpty text="Nothing coming up in the next week. Tasks and calendar events will appear here." />
            ) : (
              <ul className="space-y-3">
                {upcoming.map((u, i) => (
                  <li key={`${u.date}-${u.title}`} className="flex items-center gap-3">
                    <span className={`w-11 shrink-0 rounded-full px-2 py-1 text-center text-[11px] font-medium ${i === 0 ? 'bg-charcoal-800 text-white' : 'border border-cream-300 text-charcoal-600'}`}>
                      {weekdayShort(u.date)}
                    </span>
                    <p className="min-w-0 flex-1 truncate text-sm text-charcoal-800">{u.title}</p>
                    <span className="shrink-0 text-xs text-charcoal-400">{formatDate(u.date).replace(/^.*, /, '')}</span>
                  </li>
                ))}
              </ul>
            )}
          </Widget>
        );
      case 'journal':
        return (
          <Widget key={id} {...widgetProps(id)} action={{ label: 'Journal', onClick: () => onNavigate('journal') }}>
            {recentJournal ? (
              <button onClick={() => onNavigate('journal')} className="block w-full text-left">
                <p className="text-xs font-medium uppercase tracking-wide text-sage-600">{formatDate(recentJournal.entry_date)}</p>
                <p className="mt-1 line-clamp-3 whitespace-pre-line text-sm leading-relaxed text-charcoal-600">{recentJournal.content}</p>
                {recentJournal.entry_date !== today && (
                  <p className="mt-2 text-[11px] italic text-charcoal-400">Tap to continue {recentJournal.entry_date === isoPlusDays(today, -1) ? "yesterday's" : 'this'} entry</p>
                )}
              </button>
            ) : (
              <GuidedEmpty
                text="No journal entries yet. Writing a few lines takes a minute — tap the + button or open Journal."
                button={{ label: 'Write', onClick: () => onNavigate('journal') }}
              />
            )}
          </Widget>
        );
      case 'reflection':
        if (!showReflection) return null;
        return (
          <Widget key={id} {...widgetProps(id)}>
            <div className="flex items-start gap-3 rounded-xl bg-sage-50 px-4 py-3">
              <MoonStar className="mt-0.5 h-4 w-4 shrink-0 text-sage-600" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-charcoal-900">{prompt}</p>
                <button onClick={() => onNavigate('journal')} className="mt-1.5 flex items-center gap-1 text-xs font-medium text-sage-700 hover:text-sage-800">
                  Reflect in Journal <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          </Widget>
        );
      default:
        return null;
    }
  }

  const visibleWidgets = prefs.order.filter((id) => !prefs.hidden.includes(id));

  return (
    <div className="animate-fade-up mx-auto w-full max-w-2xl lg:max-w-5xl">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-charcoal-900">
            {greeting}{firstName ? `, ${firstName}` : ''}
          </h1>
          <p className="mt-0.5 text-sm text-charcoal-400">{formatDate(today)}</p>
        </div>
        <button
          onClick={() => setEditing((v) => !v)}
          className="btn-secondary shrink-0 px-3 py-2 text-xs"
          aria-pressed={editing}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {editing ? 'Done' : 'Customize'}
        </button>
      </div>

      {editing && (
        <p className="mb-4 rounded-xl bg-sage-50 px-4 py-2.5 text-xs text-sage-800">
          Reorder with the arrows or hide widgets with the eye button. Your layout is saved on this device.
        </p>
      )}

      <div className="space-y-4 lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:space-y-0">
        {visibleWidgets.map((id) => renderWidget(id))}
      </div>

      {prefs.hidden.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-cream-300 bg-white/60 px-4 py-3">
          <span className="text-xs text-charcoal-400">Hidden widgets:</span>
          {prefs.hidden.map((id) => (
            <button
              key={id}
              onClick={() => setHidden(id, false)}
              className="rounded-full border border-cream-300 bg-white px-2.5 py-1 text-[11px] font-medium text-charcoal-600 hover:border-sage-400 hover:text-sage-700"
            >
              + {WIDGET_LABELS[id]}
            </button>
          ))}
          <button onClick={() => setPrefs((p) => ({ ...p, hidden: [] }))} className="text-[11px] font-medium text-sage-700 hover:text-sage-800">
            Restore all
          </button>
        </div>
      )}
    </div>
  );
}

function Widget({
  title,
  editing,
  canUp,
  canDown,
  onMoveUp,
  onMoveDown,
  onHide,
  action,
  children,
}: {
  id: WidgetId;
  title: string;
  editing?: boolean;
  canUp?: boolean;
  canDown?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onHide?: () => void;
  action?: { label: string; onClick: () => void };
  children: ReactNode;
}) {
  return (
    <section className="card p-4 sm:p-5">
      <div className="mb-3 flex items-center gap-1">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.07em] text-charcoal-400">{title}</h2>
        <span className="flex-1" />
        {editing ? (
          <>
            <IconBtn label={`Move ${title} up`} disabled={!canUp} onClick={onMoveUp}><ChevronUp className="h-3.5 w-3.5" /></IconBtn>
            <IconBtn label={`Move ${title} down`} disabled={!canDown} onClick={onMoveDown}><ChevronDown className="h-3.5 w-3.5" /></IconBtn>
            <IconBtn label={`Hide ${title}`} onClick={onHide}><EyeOff className="h-3.5 w-3.5" /></IconBtn>
          </>
        ) : action ? (
          <button onClick={action.onClick} className="flex items-center gap-1 text-xs font-medium text-sage-600 hover:text-sage-700">
            {action.label} <ArrowRight className="h-3 w-3" />
          </button>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function IconBtn({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick?: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="rounded-md p-1 text-charcoal-400 transition-colors hover:bg-cream-100 hover:text-charcoal-800 disabled:opacity-30 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

function GuidedEmpty({ text, button }: { text: string; button?: { label: string; onClick: () => void } }) {
  return (
    <div className="rounded-xl border border-dashed border-cream-300 bg-cream-50 px-4 py-4 text-center">
      <p className="text-sm text-charcoal-400">{text}</p>
      {button && (
        <button onClick={button.onClick} className="mt-2 text-xs font-medium text-sage-700 hover:text-sage-800">
          {button.label}
        </button>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-cream-300/80 px-3 py-2.5">
      <p className="text-[10px] font-medium uppercase tracking-wide text-charcoal-400">{label}</p>
      <p className="tabular mt-1 text-lg font-bold text-charcoal-900">{value}</p>
    </div>
  );
}

function TaskRow({ task, onToggle, trailingChip }: { task: Task; onToggle: () => void; trailingChip?: string }) {
  return (
    <li className="flex items-center gap-3">
      <button
        onClick={onToggle}
        aria-label={`Complete ${task.title}`}
        className="-my-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-charcoal-300 transition-colors hover:text-sage-500"
      >
        <Circle className="h-5 w-5" />
      </button>
      <p className="min-w-0 flex-1 truncate text-sm font-medium text-charcoal-800">{task.title}</p>
      {task.priority === 'high' ? (
        <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-600">High</span>
      ) : trailingChip ? (
        <span className="shrink-0 rounded-full border border-cream-300 px-2 py-0.5 text-[11px] font-medium text-charcoal-600">{trailingChip}</span>
      ) : null}
    </li>
  );
}
