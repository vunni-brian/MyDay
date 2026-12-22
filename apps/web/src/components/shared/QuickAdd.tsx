import { useEffect, useRef, useState, type FormEvent } from 'react';
import { supabase } from '@/services/supabase';
import { useAuth } from '@/app/providers/AuthProvider';
import type { FinancialAccount, Priority, TxKind } from '@/types';
import { todayISO } from '@/lib/format';
import { enqueue, type QueuedEntry } from '@/lib/offline';
import { BottomSheet, SegTabs } from '@/components/ui';
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, type TransactionFormKind } from '@/features/finance/TransactionForm';
import { ArrowRight } from 'lucide-react';

type QuickTab = 'expense' | 'income' | 'task' | 'activity' | 'journal';

/**
 * Global quick-add sheet (wireframe: quick-add.html). Opens from any screen
 * via the FAB; Expense is the default tab with the amount focused.
 */
export default function QuickAdd({
  open,
  onClose,
  onSaved,
  onGoToMoney,
  onOpenFullTransaction,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  onGoToMoney: () => void;
  onOpenFullTransaction: (kind: TransactionFormKind) => void;
}) {
  const { user, settings } = useAuth();
  const currency = settings?.currency ?? 'UGX';
  const [tab, setTab] = useState<QuickTab>('expense');
  const [accounts, setAccounts] = useState<FinancialAccount[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);

  // Money fields
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [category, setCategory] = useState('');
  const [txDate, setTxDate] = useState(todayISO());
  // Task / activity / journal fields
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(todayISO());
  const [priority, setPriority] = useState<Priority>('medium');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [content, setContent] = useState('');

  useEffect(() => {
    if (!open) return;
    setTab('expense');
    setAmount('');
    setCategory('');
    setTitle('');
    setContent('');
    setTxDate(todayISO());
    setDueDate(todayISO());
    setStartTime('');
    setEndTime('');
    setPriority('medium');
    setError(null);
    (async () => {
      const { data } = await supabase.from('financial_accounts').select('*').order('created_at', { ascending: true });
      const accs = (data ?? []) as FinancialAccount[];
      setAccounts(accs);
      setAccountId((prev) => prev || accs[0]?.id || '');
    })();
    const t = setTimeout(() => amountRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (open && tab === 'expense') {
      const t = setTimeout(() => amountRef.current?.focus(), 60);
      return () => clearTimeout(t);
    }
  }, [open, tab]);

  const selectedAccount = accounts?.find((a) => a.id === accountId);
  const txKind: TxKind = tab === 'income' ? 'income' : 'expense';

  /**
   * Saves a row now, or queues it offline (no connection, or a network
   * error from Supabase) to sync later via flushQueue. Queued saves close
   * the sheet like normal saves — the row appears once back online.
   */
  async function saveRow(
    table: QueuedEntry['table'],
    payload: Record<string, unknown>,
  ): Promise<'saved' | 'queued' | 'error'> {
    if (navigator.onLine) {
      const { error } = await supabase.from(table).insert(payload);
      if (!error) return 'saved';
      if (!/failed to fetch|network|load failed/i.test(error.message ?? '')) return 'error';
    }
    return enqueue(table, payload, user?.id) ? 'queued' : 'error';
  }

  async function submitMoney(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const amt = Number(amount);
    if (!accountId || !Number.isFinite(amt) || amt <= 0) {
      setError('Choose an account and enter an amount greater than zero.');
      setBusy(false);
      return;
    }
    const result = await saveRow('transactions', {
      account_id: accountId,
      kind: txKind,
      amount: amt,
      currency: selectedAccount?.currency ?? currency,
      category: category.trim() || (txKind === 'income' ? 'Income' : 'Expense'),
      description: '',
      occurred_on: txDate,
    });
    setBusy(false);
    if (result === 'error') {
      setError('Could not save. Please try again.');
      return;
    }
    onSaved();
    onClose();
  }

  async function submitTask(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await saveRow('tasks', {
      title: title.trim(),
      due_date: dueDate || null,
      priority,
    });
    setBusy(false);
    if (result === 'error') {
      setError('Could not save the task. Please try again.');
      return;
    }
    onSaved();
    onClose();
  }

  async function submitActivity(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await saveRow('activities', {
      title: title.trim(),
      activity_date: txDate,
      start_time: startTime || null,
      end_time: endTime || null,
    });
    setBusy(false);
    if (result === 'error') {
      setError('Could not save the activity. Please try again.');
      return;
    }
    onSaved();
    onClose();
  }

  async function submitJournal(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const result = await saveRow('journal_entries', {
      entry_date: todayISO(),
      title: '',
      content: content.trim(),
    });
    setBusy(false);
    if (result === 'error') {
      setError('Could not save the entry. Please try again.');
      return;
    }
    onSaved();
    onClose();
  }

  const categories = txKind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <BottomSheet open={open} onClose={onClose} title="Quick add">
      <SegTabs
        ariaLabel="Quick add type"
        value={tab}
        onChange={(v) => {
          setTab(v);
          setError(null);
        }}
        options={[
          { value: 'expense', label: 'Expense' },
          { value: 'income', label: 'Income' },
          { value: 'task', label: 'Task' },
          { value: 'activity', label: 'Activity' },
          { value: 'journal', label: 'Journal' },
        ]}
      />

      <div className="mt-4">
        {(tab === 'expense' || tab === 'income') && (
          <form onSubmit={submitMoney} className="space-y-3">
            <div>
              <label className="label" htmlFor="qa-amount">Amount</label>
              <div className="relative">
                <input
                  ref={amountRef}
                  id="qa-amount"
                  className="input tabular pr-16 text-2xl font-semibold"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0"
                />
                <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-charcoal-400">
                  {selectedAccount?.currency ?? currency}
                </span>
              </div>
            </div>
            {accounts !== null && accounts.length === 0 ? (
              <div className="rounded-xl bg-cream-100 px-4 py-3 text-sm text-charcoal-600">
                Add a money account first, then quick-add will work from anywhere.
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onGoToMoney();
                  }}
                  className="mt-1 flex items-center gap-1 text-sm font-medium text-sage-700"
                >
                  Go to Money <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <>
                <div>
                  <label className="label" htmlFor="qa-account">Account</label>
                  <select id="qa-account" className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                    {(accounts ?? []).map((a) => (
                      <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label" htmlFor="qa-category">Category</label>
                  <input
                    id="qa-category"
                    className="input"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder={txKind === 'income' ? 'Salary' : 'Food'}
                    list="qa-categories"
                  />
                  <datalist id="qa-categories">
                    {categories.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="label" htmlFor="qa-date">Date</label>
                  <input id="qa-date" className="input" type="date" value={txDate} onChange={(e) => setTxDate(e.target.value)} />
                </div>
                {error && <p className="rounded-xl border border-red-100 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
                <button type="submit" className="btn-primary w-full" disabled={busy || !accounts || accounts.length === 0}>
                  {busy ? 'Saving…' : txKind === 'income' ? 'Save income' : 'Save expense'}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenFullTransaction(txKind)}
                  className="flex w-full items-center justify-center gap-1 text-xs font-medium text-sage-700 hover:text-sage-800"
                >
                  More details (payment method, note, transfer) <ArrowRight className="h-3 w-3" />
                </button>
              </>
            )}
          </form>
        )}

        {tab === 'task' && (
          <form onSubmit={submitTask} className="space-y-3">
            <div>
              <label className="label" htmlFor="qa-task">Task</label>
              <input id="qa-task" className="input" required autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Pay electricity bill" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="qa-task-due">Due date</label>
                <input id="qa-task-due" className="input" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="qa-task-priority">Priority</label>
                <select id="qa-task-priority" className="input" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
            </div>
            {error && <p className="rounded-xl border border-red-100 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
            <button type="submit" className="btn-primary w-full" disabled={busy}>{busy ? 'Saving…' : 'Add task'}</button>
          </form>
        )}

        {tab === 'activity' && (
          <form onSubmit={submitActivity} className="space-y-3">
            <div>
              <label className="label" htmlFor="qa-activity">Activity</label>
              <input id="qa-activity" className="input" required autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Morning walk" />
            </div>
            <div>
              <label className="label" htmlFor="qa-activity-date">Date</label>
              <input id="qa-activity-date" className="input" type="date" value={txDate} onChange={(e) => setTxDate(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="qa-activity-start">Start (optional)</label>
                <input id="qa-activity-start" className="input" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="qa-activity-end">End (optional)</label>
                <input id="qa-activity-end" className="input" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
              </div>
            </div>
            {error && <p className="rounded-xl border border-red-100 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
            <button type="submit" className="btn-primary w-full" disabled={busy}>{busy ? 'Saving…' : 'Add activity'}</button>
          </form>
        )}

        {tab === 'journal' && (
          <form onSubmit={submitJournal} className="space-y-3">
            <div>
              <label className="label" htmlFor="qa-journal">Today&apos;s journal</label>
              <textarea
                id="qa-journal"
                className="input min-h-[110px] resize-y"
                required
                autoFocus
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write freely…"
              />
            </div>
            {error && <p className="rounded-xl border border-red-100 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
            <button type="submit" className="btn-primary w-full" disabled={busy}>{busy ? 'Saving…' : 'Save to journal'}</button>
            <p className="text-center text-xs text-charcoal-400">Open the Journal tab for mood, guided sections and history.</p>
          </form>
        )}
      </div>
    </BottomSheet>
  );
}
