import { useState, useEffect, useMemo } from 'react';
import { supabase } from '@/services/supabase';
import { useAuth } from '@/app/providers/AuthProvider';
import type { FinancialAccount, JournalEntry, Task, Transaction } from '@/types';

type JournalDateRow = Pick<JournalEntry, 'id' | 'entry_date'>;
type TaskSummaryRow = Pick<Task, 'id' | 'status' | 'completed_at'>;
import { formatUGX } from '@/lib/format';
import { filterByCurrency, isTransfer } from '@/lib/money';
import { fetchAllPages } from '@/lib/pagination';
import { PageLoader } from '@/components/ui';
import { BarChart3, ArrowDownLeft, ArrowUpRight, BookOpen, CheckCircle2, Repeat } from 'lucide-react';

const MONTH_NAMES = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

export default function ReportsPage() {
  const { settings } = useAuth();
  const currency = settings?.currency ?? 'UGX';

  const [tx, setTx] = useState<Transaction[] | null>(null);
  const [accounts, setAccounts] = useState<FinancialAccount[] | null>(null);
  const [journal, setJournal] = useState<JournalDateRow[] | null>(null);
  const [tasks, setTasks] = useState<TaskSummaryRow[] | null>(null);
  const [habitLogs, setHabitLogs] = useState<number | null>(null);
  const [range, setRange] = useState<'m3' | 'm6' | 'm12'>('m6');

  useEffect(() => {
    (async () => {
      const since = new Date();
      since.setMonth(since.getMonth() - 11);
      const sinceISO = `${since.getFullYear()}-${String(since.getMonth() + 1).padStart(2, '0')}-01`;
      const [t, a, j, k, hlResult] = await Promise.all([
        fetchAllPages<Transaction>((from, to) =>
          supabase.from('transactions').select('*').gte('occurred_on', sinceISO).order('occurred_on').range(from, to),
        ).catch(() => [] as Transaction[]),
        fetchAllPages<FinancialAccount>((from, to) =>
          supabase.from('financial_accounts').select('*').range(from, to),
        ).catch(() => [] as FinancialAccount[]),
        fetchAllPages<JournalDateRow>((from, to) =>
          supabase.from('journal_entries').select('id, entry_date').order('entry_date', { ascending: false }).range(from, to),
        ).catch(() => [] as JournalDateRow[]),
        fetchAllPages<TaskSummaryRow>((from, to) =>
          supabase.from('tasks').select('id, status, completed_at').order('created_at', { ascending: false }).range(from, to),
        ).catch(() => [] as TaskSummaryRow[]),
        supabase.from('habit_logs').select('id', { count: 'exact', head: true }),
      ]);
      const hl = hlResult.count;
      setTx(t ?? []);
      setAccounts(a ?? []);
      setJournal(j ?? []);
      setTasks(k ?? []);
      setHabitLogs(hl ?? 0);
    })();
  }, []);

  const months = useMemo(() => {
    const n = range === 'm3' ? 3 : range === 'm6' ? 6 : 12;
    const out: { key: string; label: string }[] = [];
    const now = new Date();
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      out.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: MONTH_NAMES[d.getMonth()] });
    }
    return out;
  }, [range]);

  const accountsById = useMemo(
    () => new Map((accounts ?? []).map((a) => [a.id, a])),
    [accounts],
  );

  const currencyTx = useMemo(() => {
    if (!tx) return [];
    return filterByCurrency(
      tx.filter((t) => !isTransfer(t)),
      accountsById,
      currency,
      currency,
    );
  }, [tx, accountsById, currency]);

  const series = useMemo(() => {
    return months.map((m) => {
      const rows = currencyTx.filter((t) => t.occurred_on.startsWith(m.key));
      return {
        ...m,
        income: rows.filter((t) => t.kind === 'income').reduce((s, t) => s + Number(t.amount), 0),
        expense: rows.filter((t) => t.kind === 'expense').reduce((s, t) => s + Number(t.amount), 0),
      };
    });
  }, [currencyTx, months]);

  const topCategories = useMemo(() => {
    const since = months[0]?.key ?? '';
    const rows = currencyTx.filter((t) => t.kind === 'expense' && t.category && t.occurred_on >= since);
    const sums = new Map<string, number>();
    for (const r of rows) sums.set(r.category, (sums.get(r.category) ?? 0) + Number(r.amount));
    return [...sums.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [currencyTx, months]);

  if (tx === null || accounts === null || journal === null || tasks === null || habitLogs === null) return <PageLoader />;

  const maxVal = Math.max(1, ...series.map((s) => Math.max(s.income, s.expense)));
  const totalIncome = series.reduce((s, m) => s + m.income, 0);
  const totalExpense = series.reduce((s, m) => s + m.expense, 0);
  const completedTasks = tasks.filter((t) => t.status === 'done').length;
  const journalThisMonth = journal.filter((j) => j.entry_date.startsWith(new Date().toISOString().slice(0, 7))).length;

  return (
    <div className="animate-fade-up space-y-6">
      <div className="flex rounded-xl border border-cream-300 bg-white p-1 w-fit">
        {([['m3', '3 months'], ['m6', '6 months'], ['m12', '12 months']] as const).map(([k, label]) => (
          <button
            key={k}
            onClick={() => setRange(k)}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${
              range === k ? 'bg-sage-100 text-sage-700' : 'text-charcoal-400 hover:text-charcoal-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Money bar chart */}
      <section className="card p-4">
        <div className="mb-6 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-charcoal-900">
            <BarChart3 className="h-4 w-4 text-sage-600" />
            Money in vs out
          </h3>
          <div className="flex gap-4 text-xs">
            <span className="flex items-center gap-1.5 text-charcoal-600"><span className="h-2 w-2 rounded-full bg-sage-500" /> In</span>
            <span className="flex items-center gap-1.5 text-charcoal-600"><span className="h-2 w-2 rounded-full bg-red-400" /> Out</span>
          </div>
        </div>
        <div className="flex h-44 items-end gap-3 sm:gap-5">
          {series.map((m) => (
            <div key={m.key} className="flex flex-1 flex-col items-center gap-1.5">
              <div className="flex h-full w-full items-end justify-center gap-1">
                <div
                  className="w-3 rounded-t-md bg-sage-500 transition-all duration-500 sm:w-4"
                  style={{ height: `${(m.income / maxVal) * 100}%` }}
                  title={`In: ${formatUGX(m.income, currency)}`}
                />
                <div
                  className="w-3 rounded-t-md bg-red-400 transition-all duration-500 sm:w-4"
                  style={{ height: `${(m.expense / maxVal) * 100}%` }}
                  title={`Out: ${formatUGX(m.expense, currency)}`}
                />
              </div>
              <span className="text-[10px] text-charcoal-400">{m.label}</span>
            </div>
          ))}
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 border-t border-cream-200 pt-4">
          <div className="flex items-center gap-2.5">
            <ArrowDownLeft className="h-4 w-4 text-sage-600" />
            <div>
              <p className="tabular text-sm font-semibold text-charcoal-900">{formatUGX(totalIncome, currency)}</p>
              <p className="text-xs text-charcoal-400">total received</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <ArrowUpRight className="h-4 w-4 text-red-500" />
            <div>
              <p className="tabular text-sm font-semibold text-charcoal-900">{formatUGX(totalExpense, currency)}</p>
              <p className="text-xs text-charcoal-400">total spent</p>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Top spending categories */}
        <section className="card p-4">
          <h3 className="mb-4 text-sm font-semibold text-charcoal-900">Where money goes</h3>
          {topCategories.length === 0 ? (
            <p className="rounded-xl bg-cream-50 px-4 py-6 text-center text-sm text-charcoal-400">
              Categorise your expenses to see this breakdown.
            </p>
          ) : (
            <ul className="space-y-3">
              {topCategories.map(([name, amount]) => {
                const pct = Math.round((amount / totalExpense) * 100);
                return (
                  <li key={name}>
                    <div className="mb-1 flex items-center justify-between text-sm">
                      <span className="text-charcoal-800">{name}</span>
                      <span className="tabular text-xs font-medium text-charcoal-600">{formatUGX(amount, currency)}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-cream-200">
                      <div className="h-full rounded-full bg-sage-400" style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Personal life summary */}
        <section className="card p-4">
          <h3 className="mb-4 text-sm font-semibold text-charcoal-900">Life summary</h3>
          <ul className="space-y-3.5">
            <SummaryRow icon={<BookOpen className="h-4 w-4" />} value={String(journal.length)} label="journal entries, all time" />
            <SummaryRow icon={<BookOpen className="h-4 w-4" />} value={String(journalThisMonth)} label="entries this month" />
            <SummaryRow icon={<CheckCircle2 className="h-4 w-4" />} value={`${completedTasks} of ${tasks.length}`} label="tasks completed" />
            <SummaryRow icon={<Repeat className="h-4 w-4" />} value={String(habitLogs)} label="habit check-ins, all time" />
            <SummaryRow icon={<ArrowDownLeft className="h-4 w-4" />} value={String(accounts.length)} label={'accounts tracked'} />
          </ul>
        </section>
      </div>
    </div>
  );
}

function SummaryRow({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  return (
    <li className="flex items-center gap-3">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sage-50 text-sage-600">{icon}</span>
      <div>
        <p className="tabular text-sm font-semibold text-charcoal-900">{value}</p>
        <p className="text-xs text-charcoal-400">{label}</p>
      </div>
    </li>
  );
}
