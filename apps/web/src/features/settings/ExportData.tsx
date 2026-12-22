import { useState } from 'react';
import { supabase } from '@/services/supabase';
import { Loader2, Download, CheckCircle2 } from 'lucide-react';
import { fetchAllPages } from '@/lib/pagination';

export default function ExportData() {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function exportAll() {
    setBusy(true);
    setError(null);
    setDone(false);
    try {
      const tables = [
        'activities',
        'tasks',
        'journal_entries',
        'financial_accounts',
        'transactions',
        'goals',
        'goal_milestones',
        'habits',
        'habit_logs',
        'calendar_events',
      ] as const;
      const payload: Record<string, unknown> = { exported_at: new Date().toISOString(), app: 'MyDay' };
      for (const t of tables) {
        payload[t] = await fetchAllPages((from, to) =>
          supabase.from(t).select('*').range(from, to),
        );
      }
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `myday-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setDone(true);
    } catch {
      setError('Could not export your data right now. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card p-5">
      <h3 className="text-sm font-semibold text-charcoal-900">Your data</h3>
      <p className="mt-2 text-sm leading-relaxed text-charcoal-600">
        Download everything you have recorded — activities, tasks, journal, finances, goals,
        habits and calendar — as a single file you keep.
      </p>
      <div className="mt-4 flex items-center gap-3">
        <button onClick={exportAll} className="btn-secondary" disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          Export my data
        </button>
        {done && (
          <span className="flex items-center gap-1.5 text-sm text-sage-600">
            <CheckCircle2 className="h-4 w-4" />
            Downloaded
          </span>
        )}
      </div>
      {error && <p className="mt-3 rounded-xl bg-red-50 border border-red-100 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
    </section>
  );
}
