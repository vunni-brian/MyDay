import { useState, useEffect, useMemo, type FormEvent } from 'react';
import { supabase } from '@/services/supabase';
import { useAuth } from '@/app/providers/AuthProvider';
import type { CalendarEvent } from '@/types';
import { todayISO } from '@/lib/format';
import { EmptyState, Modal, PageLoader, SegTabs } from '@/components/ui';
import { CalendarDays, Plus, ChevronLeft, ChevronRight, Trash2, Clock, ExternalLink } from 'lucide-react';

type CalendarSource = 'myday' | 'google';

function googleEmbedSrc(): string {
  const params = new URLSearchParams({
    mode: 'MONTH',
    showTitle: '0',
    showNav: '1',
    showDate: '1',
    showPrint: '0',
    showTabs: '0',
    showCalendars: '0',
    showTz: '1',
    wkst: '2',
    hl: 'en',
    ctz: 'Africa/Kampala',
  });
  return `https://calendar.google.com/calendar/embed?${params.toString()}`;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function CalendarPage() {
  const { user } = useAuth();
  const [events, setEvents] = useState<CalendarEvent[] | null>(null);
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { y: now.getFullYear(), m: now.getMonth() };
  });
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [source, setSource] = useState<CalendarSource>('myday');

  useEffect(() => {
    if (!user) return;
    load();
  }, [user]);

  async function load() {
    if (!user) return;
    const { data, error } = await supabase
      .from('calendar_events')
      .select('*')
      .order('event_date', { ascending: true })
      .order('start_time', { ascending: true, nullsFirst: false });
    setEvents(error ? [] : (data ?? []) as CalendarEvent[]);
  }

  const grid = useMemo(() => {
    const first = new Date(cursor.y, cursor.m, 1);
    const startPad = (first.getDay() + 6) % 7; // Monday-first
    const daysInMonth = new Date(cursor.y, cursor.m + 1, 0).getDate();
    const cells: (string | null)[] = Array.from({ length: startPad }, () => null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(`${cursor.y}-${String(cursor.m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [cursor]);

  const byDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const e of events ?? []) {
      const list = map.get(e.event_date) ?? [];
      list.push(e);
      map.set(e.event_date, list);
    }
    return map;
  }, [events]);

  const today = todayISO();
  const monthLabel = new Date(cursor.y, cursor.m, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

  function shiftMonth(delta: number) {
    setCursor((c) => {
      const d = new Date(c.y, c.m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  }

  async function removeEvent(e: CalendarEvent) {
    setEvents((prev) => prev?.filter((x) => x.id !== e.id) ?? prev);
    await supabase.from('calendar_events').delete().eq('id', e.id);
  }

  if (events === null) return <PageLoader />;

  const selectedEvents = selectedDate ? byDate.get(selectedDate) ?? [] : [];

  return (
    <div className="animate-fade-up">
      <div className="mb-4">
        <SegTabs
          ariaLabel="Calendar source"
          value={source}
          onChange={setSource}
          options={[
            { value: 'myday', label: 'MyDay' },
            { value: 'google', label: 'Google Calendar' },
          ]}
        />
      </div>

      {source === 'google' ? (
        <section className="card overflow-hidden p-0" aria-label="Google Calendar">
          <iframe
            title="Google Calendar"
            src={googleEmbedSrc()}
            className="block h-[640px] w-full border-0"
            loading="lazy"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-cream-200 px-4 py-3">
            <p className="text-xs text-charcoal-500">
              Embedded Google Calendar (Africa/Kampala). Sign-in happens inside Google — MyDay can&apos;t see your Google events or credentials.
            </p>
            <a
              href="https://calendar.google.com/calendar/u/0/r"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-sage-700 hover:text-sage-800"
            >
              Open in Google Calendar <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </section>
      ) : (
        <>
      <div className="card mb-4 flex items-center justify-between px-4 py-3">
        <button onClick={() => shiftMonth(-1)} className="rounded-lg p-2 text-charcoal-400 hover:bg-cream-100 hover:text-charcoal-800">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <p className="text-sm font-semibold text-charcoal-900">{monthLabel}</p>
        <button onClick={() => shiftMonth(1)} className="rounded-lg p-2 text-charcoal-400 hover:bg-cream-100 hover:text-charcoal-800">
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      <div className="card p-4">
        <div className="mb-2 grid grid-cols-7 gap-1">
          {WEEKDAYS.map((d) => (
            <div key={d} className="text-center text-[11px] font-medium uppercase tracking-wide text-charcoal-400">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {grid.map((iso, i) => {
            if (!iso) return <div key={`pad-${i}`} />;
            const dayEvents = byDate.get(iso) ?? [];
            const isToday = iso === today;
            const isSelected = iso === selectedDate;
            return (
              <button
                key={iso}
                onClick={() => setSelectedDate(isSelected ? null : iso)}
                className={`flex aspect-square flex-col items-center justify-start rounded-xl p-1.5 text-sm transition-all sm:aspect-[7/5] sm:items-stretch ${
                  isSelected ? 'bg-sage-100 ring-2 ring-sage-400' : isToday ? 'bg-cream-200/70' : 'hover:bg-cream-100'
                }`}
              >
                <span className={`tabular text-xs sm:text-sm ${isToday ? 'font-bold text-sage-700' : 'text-charcoal-600'}`}>
                  {Number(iso.slice(8))}
                </span>
                {dayEvents.length > 0 && (
                  <span className="mt-0.5 flex flex-wrap justify-center gap-0.5 sm:justify-start">
                    {dayEvents.slice(0, 3).map((e) => (
                      <span key={e.id} className="h-1.5 w-1.5 rounded-full bg-sage-500" />
                    ))}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {selectedDate && (
        <section className="card mt-4 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-charcoal-900">
              {new Date(selectedDate + 'T00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
            </h3>
            <button onClick={() => { setModalOpen(true); }} className="btn-secondary px-3 py-1.5 text-xs">
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
          {selectedEvents.length === 0 ? (
            <p className="rounded-xl bg-cream-50 px-4 py-5 text-center text-sm text-charcoal-400">Nothing scheduled.</p>
          ) : (
            <ul className="space-y-2">
              {selectedEvents.map((e) => (
                <li key={e.id} className="group flex items-center gap-3 rounded-xl bg-cream-50 px-3.5 py-2.5">
                  <Clock className="h-4 w-4 shrink-0 text-sage-600" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-charcoal-900">{e.title}</p>
                    {e.start_time && (
                      <p className="tabular text-xs text-charcoal-400">
                        {e.start_time.slice(0, 5)}{e.end_time ? ` – ${e.end_time.slice(0, 5)}` : ''}
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() => removeEvent(e)}
                    className="shrink-0 rounded-lg p-1.5 text-charcoal-300 opacity-0 transition-all hover:bg-red-50 hover:text-red-500 group-hover:opacity-100"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {events.length === 0 && !selectedDate && (
        <div className="mt-5">
          <EmptyState
            icon={<CalendarDays className="h-5 w-5" />}
            title="No events this month"
            hint="Tap a day on the calendar to schedule something."
          />
        </div>
      )}

      <EventModal open={modalOpen} defaultDate={selectedDate ?? today} onClose={() => { setModalOpen(false); load(); }} />
        </>
      )}
    </div>
  );
}

function EventModal({ open, defaultDate, onClose }: { open: boolean; defaultDate: string; onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) { setTitle(''); setDate(defaultDate); setStart(''); setEnd(''); setNotes(''); setError(null); }
  }, [open, defaultDate]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase.from('calendar_events').insert({
      title: title.trim(),
      notes: notes.trim(),
      event_date: date,
      start_time: start || null,
      end_time: end || null,
    });
    setBusy(false);
    if (error) { setError('Could not save the event. Please try again.'); return; }
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title="New event">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="e-title">Event</label>
          <input id="e-title" className="input" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Dentist appointment" />
        </div>
        <div>
          <label className="label" htmlFor="e-date">Date</label>
          <input id="e-date" className="input" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="e-start">Start</label>
            <input id="e-start" className="input" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="e-end">End</label>
            <input id="e-end" className="input" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="e-notes">Notes (optional)</label>
          <textarea id="e-notes" className="input min-h-[64px] resize-y" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        {error && <p className="rounded-xl bg-red-50 border border-red-100 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
        <button type="submit" className="btn-primary w-full" disabled={busy}>Add event</button>
      </form>
    </Modal>
  );
}
