import { useState, useEffect, type FormEvent } from 'react';
import { supabase } from '@/services/supabase';
import { updateOrQueue } from '@/lib/offline';
import { useAuth } from '@/app/providers/AuthProvider';
import type { Activity } from '@/types';
import { todayISO, formatTime } from '@/lib/format';
import { EmptyState, Modal, PageLoader } from '@/components/ui';
import { Sun, Plus, Check, Circle, Clock, ChevronLeft, ChevronRight } from 'lucide-react';

export default function MyDayPage() {
  const { user } = useAuth();
  const [date, setDate] = useState(todayISO());
  const [activities, setActivities] = useState<Activity[] | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Activity | null>(null);

  const [error, setError] = useState<string | null>(null);

  async function load() {
    if (!user) return;
    setError(null);
    const { data, error } = await supabase
      .from('activities')
      .select('*')
      .eq('activity_date', date)
      .order('start_time', { ascending: true, nullsFirst: false });
    if (error) {
      setError('Could not load your activities. Please try again.');
      setActivities([]);
      return;
    }
    setActivities((data ?? []) as Activity[]);
  }

  useEffect(() => { load(); }, [user, date]);

  async function toggleDone(a: Activity) {
    const next = a.status === 'done' ? 'planned' : 'done';
    setActivities((prev) => prev?.map((x) => (x.id === a.id ? { ...x, status: next } : x)) ?? prev);
    await updateOrQueue('activities', {
      ...(a as unknown as Record<string, unknown>),
      status: next,
    }, user?.id);
  }

  async function remove(a: Activity) {
    setActivities((prev) => prev?.filter((x) => x.id !== a.id) ?? prev);
    await supabase.from('activities').delete().eq('id', a.id);
  }

  function shiftDate(days: number) {
    const [y, m, d] = date.split('-').map(Number);
    const dt = new Date(y, m - 1, d + days);
    const yy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    setDate(`${yy}-${mm}-${dd}`);
  }

  const doneCount = activities?.filter((a) => a.status === 'done').length ?? 0;

  return (
    <div className="animate-fade-up">
      {/* Date navigation */}
      <div className="card mb-4 flex items-center justify-between px-4 py-3">
        <button onClick={() => shiftDate(-1)} className="rounded-lg p-2 text-charcoal-400 hover:bg-cream-100 hover:text-charcoal-800">
          <ChevronLeft className="h-5 w-5" />
        </button>
        <div className="text-center">
          <p className="text-sm font-medium text-charcoal-900">{formatDayLabel(date)}</p>
          {activities && activities.length > 0 && (
            <p className="text-xs text-charcoal-400">
              {doneCount} of {activities.length} done
            </p>
          )}
        </div>
        <button onClick={() => shiftDate(1)} className="rounded-lg p-2 text-charcoal-400 hover:bg-cream-100 hover:text-charcoal-800">
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {error && (
        <p className="mb-4 rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-700">{error}</p>
      )}

      {activities === null ? (
        <PageLoader />
      ) : activities.length === 0 ? (
        <EmptyState
          icon={<Sun className="h-5 w-5" />}
          title="Nothing planned for this day"
          hint="Add your first activity to start shaping your day."
        />
      ) : (
        <ul className="space-y-2.5">
          {activities.map((a) => (
            <li key={a.id} className="card group flex items-center gap-3.5 px-4 py-3.5">
              <button
                onClick={() => toggleDone(a)}
                className={a.status === 'done' ? 'text-sage-600' : 'text-charcoal-300 hover:text-sage-500'}
                title={a.status === 'done' ? 'Mark as planned' : 'Mark as done'}
              >
                {a.status === 'done' ? (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-sage-100">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                ) : (
                  <Circle className="h-5 w-5" />
                )}
              </button>
              <div className="min-w-0 flex-1">
                <p className={`truncate text-sm font-medium ${a.status === 'done' ? 'text-charcoal-400 line-through' : 'text-charcoal-900'}`}>
                  {a.title}
                </p>
                {a.notes && <p className="mt-0.5 truncate text-xs text-charcoal-400">{a.notes}</p>}
              </div>
              {a.start_time && (
                <span className="tabular flex shrink-0 items-center gap-1 rounded-lg bg-cream-100 px-2 py-1 text-xs text-charcoal-600">
                  <Clock className="h-3 w-3" />
                  {formatTime(a.start_time)}{a.end_time ? ` – ${formatTime(a.end_time)}` : ''}
                </span>
              )}
              <div className="flex shrink-0 gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                <button onClick={() => { setEditing(a); setModalOpen(true); }} className="rounded-lg px-2 py-1 text-xs text-charcoal-400 hover:bg-cream-100 hover:text-charcoal-800">Edit</button>
                <button onClick={() => remove(a)} className="rounded-lg px-2 py-1 text-xs text-red-400 hover:bg-red-50 hover:text-red-600">Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <button
        onClick={() => { setEditing(null); setModalOpen(true); }}
        className="btn-primary mt-5 w-full sm:w-auto"
      >
        <Plus className="h-4 w-4" />
        Add activity
      </button>

      <ActivityModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        date={date}
        editing={editing}
        onSaved={() => { setModalOpen(false); load(); }}
      />
    </div>
  );
}

function formatDayLabel(iso: string): string {
  const today = todayISO();
  if (iso === today) return 'Today';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tmIso = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
  if (iso === tmIso) return 'Tomorrow';
  return dt.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
}

function ActivityModal({
  open,
  onClose,
  date,
  editing,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  date: string;
  editing: Activity | null;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Reset form whenever the modal opens for a different activity.
  const [lastKey, setLastKey] = useState('');
  const key = editing ? editing.id : open ? `new:${date}` : '';
  if (open && key !== lastKey) {
    setLastKey(key);
    setTitle(editing?.title ?? '');
    setNotes(editing?.notes ?? '');
    setStartTime(editing?.start_time?.slice(0, 5) ?? '');
    setEndTime(editing?.end_time?.slice(0, 5) ?? '');
    setError(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const payload = {
      title: title.trim(),
      notes: notes.trim(),
      activity_date: date,
      start_time: startTime || null,
      end_time: endTime || null,
    };
    const { error } = editing
      ? await supabase.from('activities').update(payload).eq('id', editing.id)
      : await supabase.from('activities').insert(payload);
    setBusy(false);
    if (error) {
      setError('Could not save the activity. Please try again.');
      return;
    }
    onSaved();
  }

  return (
    <Modal open={open} onClose={onClose} title={editing ? 'Edit activity' : 'New activity'}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="a-title">What will you do?</label>
          <input id="a-title" className="input" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Morning market run" />
        </div>
        <div>
          <label className="label" htmlFor="a-notes">Notes (optional)</label>
          <textarea id="a-notes" className="input min-h-[72px] resize-y" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Bring the shopping list" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="a-start">Start</label>
            <input id="a-start" className="input" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="a-end">End</label>
            <input id="a-end" className="input" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          </div>
        </div>
        {error && <p className="rounded-xl bg-red-50 border border-red-100 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
        <button type="submit" className="btn-primary w-full" disabled={busy}>
          {editing ? 'Save changes' : 'Add activity'}
        </button>
      </form>
    </Modal>
  );
}
