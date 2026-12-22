import { useEffect, useState, type ReactNode } from 'react';
import { supabase } from '@/services/supabase';
import { updateOrQueue } from '@/lib/offline';
import { useAuth } from '@/app/providers/AuthProvider';
import type { Activity, CalendarEvent, JournalEntry, Task, Transaction } from '@/types';

type AccountCurrencyRow = { id: string; currency: string };
import { filterByCurrency, formatCompact, isTransfer } from '@/lib/money';
import { fetchAllPages } from '@/lib/pagination';
import { formatDate } from '@/lib/format';
import { useTodayISO } from '@/hooks/useTodayISO';
import { PageLoader } from '@/components/ui';
import type { PageKey } from '@/app/router/navigation';
import {
  ArrowRight, ArrowUpRight, BookOpen, Check, ChevronDown, ChevronUp, Circle, EyeOff, ListChecks, MoonStar,
  Plus, RotateCcw, SlidersHorizontal, Wallet,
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

/** "09:30" / "09:30:00" -> minutes since midnight (null when unparsable). */
function timeToMinutes(t: string | null | undefined): number | null {
  if (!t) return null;
  const [h, m] = t.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

/** "09:30" -> "9:30 AM", for the pastel schedule cells. */
function formatTime(t: string | null | undefined): string {
  const mins = timeToMinutes(t);
  if (mins === null) return '';
  const h24 = Math.floor(mins / 60);
  const period = h24 < 12 ? 'AM' : 'PM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mins % 60).padStart(2, '0')} ${period}`;
}

/** Ask the app shell to open the global Quick-add sheet. */
function openQuickAdd() {
  window.dispatchEvent(new CustomEvent('myday:quick-add'));
}

export default function TodayPage({ onNavigate }: { onNavigate: (p: PageKey) => void }) {
  const { user, profile, settings } = useAuth();
  const defaultCurrency = settings?.currency ?? 'UGX';
  const today = useTodayISO();

  const [activities, setActivities] = useState<Activity[] | null>(null);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [monthTx, setMonthTx] = useState<Transaction[] | null>(null);
  const [journal, setJournal] = useState<JournalEntry[] | null>(null);
  const [events, setEvents] = useState<CalendarEvent[] | null>(null);
  const [accounts, setAccounts] = useState<AccountCurrencyRow[]>([]);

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
      const [actResult, tskResult, txResult, jrnResult, evResult, accResult] = await Promise.all([
        supabase.from('activities').select('*').eq('activity_date', today).order('start_time', { ascending: true, nullsFirst: false }),
        supabase.from('tasks').select('*').eq('status', 'todo').order('due_date', { ascending: true, nullsFirst: false }),
        fetchAllPages<Transaction>((from, to) =>
          supabase.from('transactions').select('*').gte('occurred_on', `${today.slice(0, 7)}-01`).order('occurred_on', { ascending: false }).range(from, to),
        ).catch(() => [] as Transaction[]),
        supabase.from('journal_entries').select('*').order('entry_date', { ascending: false }).order('created_at', { ascending: false }).limit(1),
        supabase.from('calendar_events').select('*').gte('event_date', today).lte('event_date', weekAhead).order('event_date', { ascending: true }),
        fetchAllPages<AccountCurrencyRow>((from, to) =>
          supabase.from('financial_accounts').select('id,currency').range(from, to),
        ).catch(() => [] as AccountCurrencyRow[]),
      ]);
      const { data: act } = actResult;
      const { data: tsk } = tskResult;
      const tx = txResult;
      const { data: jrn } = jrnResult;
      const { data: ev } = evResult;
      setActivities((act ?? []) as Activity[]);
      setTasks((tsk ?? []) as Task[]);
      setMonthTx((tx ?? []) as Transaction[]);
      setJournal((jrn ?? []) as JournalEntry[]);
      setEvents((ev ?? []) as CalendarEvent[]);
      setAccounts(accResult ?? []);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (activities === null || tasks === null || monthTx === null || journal === null || events === null) {
    return <PageLoader />;
  }

  const hour = new Date().getHours();
  // Hero copy in the reference's voice: "Welcome Back, / RAGEBOY /
  // It's Tuesday, rip into it" — adapted to the signed-in user's name.
  const displayName = profile?.full_name?.trim() || 'MyDay';
  const weekday = new Date().toLocaleDateString('en-GB', { weekday: 'long' });
  const dayPhrase =
    hour < 12 ? 'rip into it' : hour < 18 ? 'keep it moving' : 'wind it down';

  const priorityRank = { high: 0, medium: 1, low: 2 } as const;
  const dueByToday = tasks
    .filter((t) => t.due_date && t.due_date <= today)
    .sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority] || (a.due_date ?? '').localeCompare(b.due_date ?? ''));
  const priorities = (dueByToday.length > 0
    ? dueByToday
    : tasks.filter((t) => t.priority === 'high').sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'))
  ).slice(0, 3);
  const tasksToday = tasks.filter((t) => t.due_date === today);

  const accountsById = new Map(accounts.map((a) => [a.id, a]));
  const realTx = filterByCurrency(
    monthTx.filter((t) => !isTransfer(t)),
    accountsById,
    defaultCurrency,
    defaultCurrency,
  );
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

  // Overlapping hero widgets (the reference's "Task Left" / "Focus Time"
  // blocks), derived from today's real data.
  const tasksLeft = String(tasks.length).padStart(2, '0');
  const focusMinutes = activities.reduce((sum, a) => {
    const start = timeToMinutes(a.start_time);
    const end = timeToMinutes(a.end_time);
    return start !== null && end !== null && end > start ? sum + (end - start) : sum;
  }, 0);
  const nowMinutes = hour * 60 + new Date().getMinutes();
  const scheduleStrip = activities.slice(0, 4);
  // Pastel status for a schedule cell: done (mint), starting within the
  // hour (urgent pink), already due (lemon), or still waiting (sky).
  function stripStatus(a: Activity): { label: string; chipClass: string } {
    if (a.status === 'done') return { label: 'Done', chipClass: 'bg-pastel-mint' };
    const start = timeToMinutes(a.start_time);
    if (start !== null && start >= nowMinutes && start - nowMinutes <= 60) {
      return { label: 'Urgent', chipClass: 'bg-pastel-pink' };
    }
    if (start !== null && start < nowMinutes) return { label: 'Due', chipClass: 'bg-pastel-lemon' };
    return { label: 'Waiting', chipClass: 'bg-pastel-sky' };
  }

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
    }, user?.id);
  }

  async function toggleActivity(a: Activity) {
    const next = a.status === 'done' ? 'planned' : 'done';
    setActivities((prev) => prev?.map((x) => (x.id === a.id ? { ...x, status: next } : x)) ?? prev);
    await updateOrQueue('activities', {
      ...(a as unknown as Record<string, unknown>),
      status: next,
    }, user?.id);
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
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-sage-600 text-white ring-4 ring-raised dark:text-black">
                              <Check className="h-3.5 w-3.5" />
                            </span>
                          ) : (
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-raised text-charcoal-300 ring-4 ring-raised transition-colors group-hover:text-sage-500">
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
                    <span className={`w-11 shrink-0 px-2 py-1 text-center text-[11px] font-semibold ${i === 0 ? 'bg-primary text-primary-foreground' : 'border border-line text-charcoal-600'}`}>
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
    <div className="animate-fade-up mx-auto w-full max-w-none overflow-x-clip">
      {/* ── Hero: oversized name (left) + overlapping stat blocks (right) ── */}
      <section aria-label="Today summary" className="grid gap-12 lg:grid-cols-12 lg:gap-6">
        <div className="lg:col-span-7">
          <div className="flex items-start justify-between gap-3">
            <p className="text-xl font-semibold text-charcoal-400 md:text-2xl">Welcome back,</p>
            <button
              onClick={() => setEditing((v) => !v)}
              className="btn-secondary shrink-0 px-3 py-2 text-xs"
              aria-pressed={editing}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {editing ? 'Done' : 'Customize'}
            </button>
          </div>
          <h1 className="mt-2 break-words font-display text-[clamp(2.9rem,11vw,7rem)] uppercase leading-[0.88] tracking-tight text-charcoal-900">
            {displayName}
          </h1>
          <p className="mt-4 text-lg font-light tracking-[0.14em] text-charcoal-600 md:text-2xl">
            It&apos;s {weekday}, {dayPhrase}
          </p>
          <p className="tabular mt-3 text-sm text-charcoal-400">{formatDate(today)}</p>
        </div>

        <div className="relative mx-auto w-full max-w-md pr-4 lg:col-span-5 lg:mx-0 lg:max-w-none">
          <button
            onClick={() => onNavigate('plan')}
            aria-label={`${tasks.length} tasks left — open Plan`}
            className="relative ml-auto block w-[88%] bg-charcoal-100 px-5 pb-5 pt-4 text-left shadow-[14px_14px_0_0_rgb(var(--offset-strong))]"
          >
            <span className="block text-sm font-semibold text-charcoal-600">Tasks left</span>
            <span className="tabular mb-8 mt-10 block text-right font-display text-7xl leading-none text-charcoal-900 md:text-8xl">
              {tasksLeft}
            </span>
          </button>
          <button
            onClick={() => onNavigate('myday')}
            aria-label={`${focusMinutes} minutes of focus time planned today — open Schedule`}
            className="relative z-10 -mt-9 mr-auto block w-[88%] bg-[#111111] px-5 pb-4 pt-4 text-left text-[#f5f5f5] shadow-[14px_14px_0_0_rgb(var(--offset-strong))]"
          >
            <span className="block text-sm font-semibold text-neutral-400">Focus Time</span>
            <span className="mt-5 flex flex-col items-end">
              <span className="text-sm text-neutral-400">Min</span>
              <span className="tabular font-display text-7xl leading-none md:text-8xl">
                {String(focusMinutes).padStart(2, '0')}
              </span>
            </span>
          </button>
        </div>
      </section>

      {editing && (
        <p className="mt-8 bg-sage-50 px-4 py-2.5 text-xs text-sage-800">
          Reorder with the arrows or hide widgets with the eye button. Your layout is saved on this device.
        </p>
      )}

      {/* ── Pastel schedule strip + drop-zone, actions in the right column ── */}
      <section aria-label="Today's schedule" className="mt-12 grid gap-6 lg:mt-16 lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-8">
          {scheduleStrip.length === 0 ? (
            <button
              onClick={() => onNavigate('myday')}
              className="flex min-h-[150px] w-full flex-col bg-pastel-sky p-4 text-left text-charcoal-900"
            >
              <span className="flex items-center justify-between">
                <span className="tabular text-sm font-medium text-charcoal-600">All day</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden />
              </span>
              <span className="mt-6 text-base font-bold">Free</span>
              <span className="mt-auto pt-8 text-sm text-charcoal-600">Nothing planned yet today — tap to open your schedule.</span>
            </button>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4">
              {scheduleStrip.map((a) => {
                const s = stripStatus(a);
                const done = a.status === 'done';
                return (
                  <button
                    key={a.id}
                    onClick={() => toggleActivity(a)}
                    aria-label={done ? `Mark ${a.title} as planned` : `Mark ${a.title} as done`}
                    aria-pressed={done}
                    className={`flex min-h-[150px] flex-col p-4 text-left text-charcoal-900 transition-opacity hover:opacity-85 ${s.chipClass}`}
                  >
                    <span className="flex items-center justify-between">
                      <span className="tabular text-sm font-medium text-charcoal-600">{formatTime(a.start_time)}</span>
                      <ArrowUpRight className="h-4 w-4" aria-hidden />
                    </span>
                    <span className={`mt-6 text-base font-bold ${done ? 'line-through opacity-60' : ''}`}>{s.label}</span>
                    <span className={`mt-auto line-clamp-2 pt-8 text-sm text-charcoal-600 ${done ? 'line-through opacity-60' : ''}`}>{a.title}</span>
                  </button>
                );
              })}
            </div>
          )}

          <button
            onClick={openQuickAdd}
            aria-label="Quick add — drop anything into MyDay"
            className="mt-0.5 block w-full border-2 border-dashed border-sky-300 bg-sky-50/70 px-6 py-10 text-center transition-colors hover:bg-sky-50 dark:border-sky-900 dark:bg-sky-950/40 dark:hover:bg-sky-950/70 sm:py-12"
          >
            <span className="block text-xl font-light text-charcoal-800 sm:text-2xl">Add anything here…</span>
            <span className="mt-1.5 block text-sm text-charcoal-400">MyDay accepts tasks, money, journal entries, etc.</span>
          </button>
        </div>

        <div className="flex items-center justify-between lg:col-span-4 lg:items-start lg:justify-end lg:gap-12 lg:pt-2">
          <button
            onClick={openQuickAdd}
            aria-label="Quick add"
            title="Quick add"
            className="flex h-12 w-12 items-center justify-center border-2 border-charcoal-900 bg-raised text-charcoal-900 shadow-[5px_5px_0_0_rgb(var(--offset-strong))] transition-transform hover:-translate-x-px hover:-translate-y-px active:translate-x-0.5 active:translate-y-0.5"
          >
            <Plus className="h-6 w-6" strokeWidth={1.5} />
          </button>
          <button
            onClick={() => onNavigate('myday')}
            className="flex items-center gap-1.5 text-sm font-medium text-charcoal-600 transition-colors hover:text-charcoal-900"
          >
            See All <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      </section>

      {/* ── Customizable widgets below the poster composition ── */}
      <div className="mt-12 space-y-4 lg:mt-16 md:grid md:grid-cols-2 md:items-start md:gap-5 md:space-y-0">
        {visibleWidgets.map((id) => renderWidget(id))}
      </div>

      {prefs.hidden.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border border-dashed border-cream-300 bg-white/60 px-4 py-3">
          <span className="text-xs text-charcoal-400">Hidden widgets:</span>
          {prefs.hidden.map((id) => (
            <button
              key={id}
              onClick={() => setHidden(id, false)}
              className="border border-line bg-raised px-2.5 py-1 text-[11px] font-medium text-charcoal-600 hover:border-charcoal-400 hover:text-charcoal-900"
            >
              + {WIDGET_LABELS[id]}
            </button>
          ))}
          <button onClick={() => setPrefs((p) => ({ ...p, hidden: [] }))} className="text-[11px] font-semibold text-charcoal-900 hover:underline">
            Restore all
          </button>
        </div>
      )}

      <p className="mt-14 text-right text-sm text-charcoal-400 lg:mt-20">
        &ldquo;Work like nobody is watching. Break like everyone is judging.&rdquo;
      </p>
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
    <div className="border border-line bg-cream-50 px-3 py-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-charcoal-400">{label}</p>
      <p className="tabular mt-1.5 font-display text-xl leading-none text-charcoal-900">{value}</p>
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
        <span className="shrink-0 bg-pastel-pink px-2 py-0.5 text-[11px] font-semibold text-charcoal-800">High</span>
      ) : trailingChip ? (
        <span className="shrink-0 border border-line px-2 py-0.5 text-[11px] font-medium text-charcoal-600">{trailingChip}</span>
      ) : null}
    </li>
  );
}
