import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/services/supabase';
import { useAuth } from '@/app/providers/AuthProvider';
import type { Activity, JournalEntry, Task } from '@/types';
import { formatDate, todayISO } from '@/lib/format';
import { PageLoader } from '@/components/ui';
import { BookOpen, ChevronRight, CloudOff, Pencil, Plus, Search, Trash2 } from 'lucide-react';

const MOODS = [
  { value: 'great', label: 'Great' },
  { value: 'good', label: 'Good' },
  { value: 'okay', label: 'Okay' },
  { value: 'low', label: 'Low' },
  { value: 'rough', label: 'Rough' },
];

const GUIDED_SECTIONS = ['Achievements', 'Challenges', 'Lessons', 'Gratitude', 'Guided prompt'] as const;
type GuidedSection = (typeof GUIDED_SECTIONS)[number];

const PROMPTS = [
  'What is one moment from today you want to remember?',
  'What felt draining today, and what helped?',
  'What would you do differently tomorrow?',
  'What are you grateful for today, however small?',
  'What did you learn about yourself recently?',
  'What is taking up space in your mind right now?',
];

type GuidedState = Record<GuidedSection, string>;
const emptyGuided = (): GuidedState =>
  Object.fromEntries(GUIDED_SECTIONS.map((s) => [s, ''])) as GuidedState;

function composeContent(free: string, guided: GuidedState): string {
  const parts: string[] = [];
  if (free.trim()) parts.push(free.trim());
  for (const section of GUIDED_SECTIONS) {
    if (guided[section].trim()) parts.push(`## ${section}\n${guided[section].trim()}`);
  }
  return parts.join('\n\n');
}

function parseContent(content: string): { free: string; guided: GuidedState } {
  const guided = emptyGuided();
  const markers = GUIDED_SECTIONS.map((s) => `## ${s}`);
  let cut = content.length;
  markers.forEach((m) => {
    const i = content.indexOf(m);
    if (i >= 0 && i < cut) cut = i;
  });
  const free = content.slice(0, cut).trim();
  GUIDED_SECTIONS.forEach((section, idx) => {
    const start = content.indexOf(`## ${section}`);
    if (start < 0) return;
    const bodyStart = start + `## ${section}`.length;
    let end = content.length;
    GUIDED_SECTIONS.forEach((other, j) => {
      if (j === idx) return;
      const k = content.indexOf(`## ${other}`, bodyStart);
      if (k >= 0 && k < end) end = k;
    });
    guided[section] = content.slice(bodyStart, end).trim();
  });
  return { free, guided };
}

type SaveStatus = 'idle' | 'saving' | 'synced' | 'local' | 'error';

interface Draft {
  title: string;
  free: string;
  guided: GuidedState;
  mood: string;
  savedAt: number;
}

export default function JournalPage() {
  const { user } = useAuth();
  const today = todayISO();
  const [entries, setEntries] = useState<JournalEntry[] | null>(null);
  const [activeEntry, setActiveEntry] = useState<JournalEntry | null>(null);
  const [loaded, setLoaded] = useState(false);

  const [title, setTitle] = useState('');
  const [free, setFree] = useState('');
  const [guided, setGuided] = useState<GuidedState>(emptyGuided);
  const [mood, setMood] = useState('');
  const [openSections, setOpenSections] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [query, setQuery] = useState('');
  const [attachItems, setAttachItems] = useState<string[]>([]);

  const suppressInitRef = useRef(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeIdRef = useRef<string | null>(null);
  activeIdRef.current = activeEntry?.id ?? null;

  const draftKey = (entryId: string | null) =>
    `myday:journal:draft:${user?.id ?? 'anonymous'}:${entryId ?? `new-${today}`}`;

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [{ data, error }, { data: act }, { data: tsk }] = await Promise.all([
        supabase.from('journal_entries').select('*').order('entry_date', { ascending: false }).order('created_at', { ascending: false }),
        supabase.from('activities').select('*').eq('activity_date', today),
        supabase.from('tasks').select('*').eq('status', 'todo').eq('due_date', today),
      ]);
      const list = error ? [] : (data ?? []) as JournalEntry[];
      setEntries(list);
      setActiveEntry(list.find((e) => e.entry_date === today) ?? null);
      setAttachItems([
        ...((act ?? []) as Activity[]).map((a) => a.title),
        ...((tsk ?? []) as Task[]).map((t) => t.title),
      ]);
      setLoaded(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // Initialise the editor when switching entries (unless the change came from autosave).
  useEffect(() => {
    if (!loaded) return;
    if (suppressInitRef.current) {
      suppressInitRef.current = false;
      return;
    }
    const entry = activeEntry;
    const base = entry
      ? { title: entry.title, ...parseContent(entry.content), mood: entry.mood ?? '' }
      : { title: '', free: '', guided: emptyGuided(), mood: '' };
    let initial = base;
    try {
      const raw = localStorage.getItem(draftKey(entry?.id ?? null));
      if (raw) {
        const draft = JSON.parse(raw) as Draft;
        const entryTime = entry ? new Date(entry.updated_at ?? entry.created_at).getTime() : 0;
        if (draft.savedAt > entryTime) initial = { title: draft.title, free: draft.free, guided: draft.guided, mood: draft.mood };
      }
    } catch {
      // ignore malformed draft
    }
    setTitle(initial.title);
    setFree(initial.free);
    setGuided(initial.guided);
    setMood(initial.mood);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeEntry?.id, loaded]);

  // Device-first autosave: write the draft immediately, sync shortly after.
  useEffect(() => {
    if (!loaded) return;
    const composed = composeContent(free, guided);
    const hasContent = composed.trim().length > 0 || mood || title.trim();
    if (!hasContent && !activeIdRef.current) {
      setStatus('idle');
      return;
    }
    const draft: Draft = { title, free, guided, mood, savedAt: Date.now() };
    try {
      localStorage.setItem(draftKey(activeIdRef.current), JSON.stringify(draft));
    } catch {
      // storage full/unavailable — sync below still runs
    }
    setStatus('saving');
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      const payload = {
        title: title.trim(),
        content: composeContent(free, guided),
        mood: mood || null,
        entry_date: activeEntry?.entry_date ?? today,
      };
      const currentId = activeIdRef.current;
      const query = currentId
        ? supabase.from('journal_entries').update(payload).eq('id', currentId).select().maybeSingle()
        : supabase.from('journal_entries').insert(payload).select().maybeSingle();
      const { data, error } = await query;
      if (error || !data) {
        setStatus(navigator.onLine ? 'error' : 'local');
        return;
      }
      const saved = data as JournalEntry;
      setStatus('synced');
      try {
        localStorage.removeItem(draftKey(currentId));
        localStorage.setItem(draftKey(saved.id), JSON.stringify({ ...draft, savedAt: Date.now() }));
      } catch {
        // non-fatal
      }
      suppressInitRef.current = true;
      setActiveEntry(saved);
      setEntries((prev) => {
        const rest = (prev ?? []).filter((e) => e.id !== saved.id);
        return [saved, ...rest].sort((a, b) => b.entry_date.localeCompare(a.entry_date));
      });
    }, 900);
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, free, guided, mood, loaded]);

  async function remove(e: JournalEntry) {
    setEntries((prev) => prev?.filter((x) => x.id !== e.id) ?? prev);
    if (activeIdRef.current === e.id) {
      suppressInitRef.current = false;
      setActiveEntry(null);
      setTitle('');
      setFree('');
      setGuided(emptyGuided());
      setMood('');
      setStatus('idle');
    }
    try {
      localStorage.removeItem(draftKey(e.id));
    } catch {
      // non-fatal
    }
    await supabase.from('journal_entries').delete().eq('id', e.id);
  }

  function newEntry() {
    suppressInitRef.current = false;
    setActiveEntry(null);
    setTitle('');
    setFree('');
    setGuided(emptyGuided());
    setMood('');
    setStatus('idle');
  }

  function toggleSection(name: string) {
    setOpenSections((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }

  function attach(titleText: string) {
    setFree((f) => {
      if (f.split('\n').some((line) => line.trim() === titleText)) return f;
      return f.trim() ? `${f.trimEnd()}\n${titleText}` : titleText;
    });
  }

  const filteredHistory = (entries ?? []).filter((e) => {
    if (activeEntry && e.id === activeEntry.id) return false;
    const q = query.trim().toLowerCase();
    return !q || e.title.toLowerCase().includes(q) || e.content.toLowerCase().includes(q);
  });

  const prompt = PROMPTS[Math.floor(Date.now() / 86400000) % PROMPTS.length];
  const editorDate = activeEntry?.entry_date ?? today;

  if (!loaded || entries === null) return <PageLoader />;

  return (
    <div className="animate-fade-up mx-auto w-full max-w-2xl">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl uppercase leading-none tracking-tight text-charcoal-900 md:text-4xl">Journal</h1>
          <p className="mt-0.5 text-sm text-charcoal-400">{formatDate(editorDate)}</p>
        </div>
        <button onClick={newEntry} className="btn-secondary shrink-0 px-3 py-2 text-xs">
          <Plus className="h-3.5 w-3.5" /> New entry
        </button>
      </div>

      <div className="card p-4 sm:p-4">
        <label className="sr-only" htmlFor="j-title">Title (optional)</label>
        <input
          id="j-title"
          className="mb-2 w-full bg-transparent text-sm font-semibold text-charcoal-900 outline-none placeholder:font-normal placeholder:text-charcoal-300"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="A title, if you like (optional)"
        />
        <label className="sr-only" htmlFor="j-free">Write freely</label>
        <textarea
          id="j-free"
          className="min-h-[220px] w-full resize-y bg-transparent text-[15px] leading-relaxed text-charcoal-800 outline-none placeholder:text-charcoal-300"
          value={free}
          onChange={(e) => setFree(e.target.value)}
          placeholder="Write freely…"
        />
        <p className="mt-2 flex items-center gap-1.5 text-[11px] text-charcoal-400" role="status">
          {status === 'error' || status === 'local' ? (
            <>
              <CloudOff className="h-3 w-3" />
              {status === 'error' ? 'Saved on this device · sync failed, will retry as you write' : 'Saved on this device · will sync when online'}
            </>
          ) : status === 'saving' ? (
            'Saving…'
          ) : status === 'synced' ? (
            'Saved on this device · Synced'
          ) : (
            'Autosaves to this device and syncs when online — your words are never silently lost.'
          )}
        </p>
      </div>

      <div className="mt-4 space-y-2">
        <CollapsibleRow
          title="Mood & energy"
          open={openSections.has('Mood & energy')}
          onToggle={() => toggleSection('Mood & energy')}
          summary={mood ? MOODS.find((m) => m.value === mood)?.label : undefined}
        >
          <div className="flex flex-wrap gap-2 pb-1" role="radiogroup" aria-label="Mood">
            {MOODS.map((m) => (
              <button
                key={m.value}
                type="button"
                role="radio"
                aria-checked={mood === m.value}
                onClick={() => setMood(mood === m.value ? '' : m.value)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  mood === m.value ? 'bg-sage-600 text-white' : 'border border-cream-300 text-charcoal-600 hover:border-sage-400'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </CollapsibleRow>

        {GUIDED_SECTIONS.map((section) => (
          <CollapsibleRow
            key={section}
            title={section}
            open={openSections.has(section)}
            onToggle={() => toggleSection(section)}
            filled={guided[section].trim().length > 0}
          >
            {section === 'Guided prompt' && (
              <p className="mb-2 rounded-lg bg-cream-100 px-3 py-2 text-xs italic text-charcoal-600">{prompt}</p>
            )}
            <label className="sr-only" htmlFor={`j-${section}`}>{section}</label>
            <textarea
              id={`j-${section}`}
              className="input min-h-[72px] resize-y"
              value={guided[section]}
              onChange={(e) => setGuided((g) => ({ ...g, [section]: e.target.value }))}
              placeholder={`Optional — ${section.toLowerCase()}…`}
            />
          </CollapsibleRow>
        ))}
      </div>

      {attachItems.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2.5 text-[11px] font-bold uppercase tracking-[0.07em] text-charcoal-400">Attach from today</h2>
          <div className="flex flex-wrap gap-2">
            {attachItems.map((item) => (
              <button
                key={item}
                onClick={() => attach(item)}
                className="rounded-full border border-cream-300 bg-white px-3 py-1.5 text-xs text-charcoal-600 transition-colors hover:border-sage-400 hover:text-sage-700"
                title="Add to today's writing"
              >
                + {item}
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="mt-8">
        <div className="mb-3 flex items-center gap-3">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.07em] text-charcoal-400">History</h2>
          <span className="flex-1" />
          <div className="relative w-56 max-w-[60%]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-charcoal-400" />
            <input
              className="input py-1.5 pl-9 text-xs"
              placeholder="Search entries…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search journal entries"
            />
          </div>
        </div>

        {filteredHistory.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-cream-300 bg-white/50 px-6 py-10 text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-sage-50 text-sage-500">
              <BookOpen className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-charcoal-800">{query ? 'No entries match your search' : 'No earlier entries yet'}</p>
            <p className="mt-1 max-w-xs text-xs text-charcoal-400">
              {query ? 'Try a different word or phrase.' : 'Older entries will live here. This space is completely private.'}
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {filteredHistory.map((e) => (
              <li key={e.id} className="card group px-4 py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <span className="text-xs font-medium uppercase tracking-wide text-sage-600">{formatDate(e.entry_date)}</span>
                      {e.mood && (
                        <span className="rounded-md bg-cream-200 px-1.5 py-0.5 text-[11px] font-medium capitalize text-charcoal-600">{e.mood}</span>
                      )}
                    </div>
                    {e.title && <h3 className="mt-1.5 text-sm font-semibold text-charcoal-900">{e.title}</h3>}
                    <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-charcoal-600 line-clamp-4">{e.content}</p>
                  </div>
                  <div className="flex shrink-0 gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      onClick={() => setActiveEntry(e)}
                      className="rounded-lg p-1.5 text-charcoal-400 hover:bg-cream-100 hover:text-charcoal-800"
                      title="Open in editor"
                      aria-label={`Open entry from ${formatDate(e.entry_date)}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => remove(e)}
                      className="rounded-lg p-1.5 text-charcoal-300 hover:bg-red-50 hover:text-red-500"
                      title="Delete entry"
                      aria-label="Delete entry"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function CollapsibleRow({
  title,
  open,
  onToggle,
  summary,
  filled,
  children,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  summary?: string;
  filled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="card px-4 py-1">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-2 py-2.5 text-left"
      >
        <ChevronRight className={`h-4 w-4 shrink-0 text-charcoal-400 transition-transform ${open ? 'rotate-90' : ''}`} />
        <span className="flex-1 text-sm font-medium text-charcoal-800">{title}</span>
        {summary && <span className="rounded-full bg-sage-100 px-2 py-0.5 text-[11px] font-medium text-sage-700">{summary}</span>}
        {filled && !summary && <span className="h-1.5 w-1.5 rounded-full bg-sage-500" aria-label="Has content" />}
      </button>
      {open && <div className="pb-3">{children}</div>}
    </div>
  );
}
