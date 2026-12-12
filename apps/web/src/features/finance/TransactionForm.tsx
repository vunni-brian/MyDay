import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '@/services/supabase';
import type { FinancialAccount, TxKind } from '@/types';
import { todayISO } from '@/lib/format';
import { TRANSFER_CATEGORY } from '@/lib/money';
import { SegTabs } from '@/components/ui';
import { ArrowRight } from 'lucide-react';

export type TransactionFormKind = TxKind | 'transfer';

export const EXPENSE_CATEGORIES = ['Food', 'Transport', 'Rent', 'Airtime', 'Shopping', 'Health', 'Education', 'Utilities', 'Other'];
export const INCOME_CATEGORIES = ['Salary', 'Business', 'Gift', 'Refund', 'Other'];

export const PAYMENT_METHODS = ['Cash', 'Mobile money', 'Bank transfer', 'Card', 'Other'] as const;

/**
 * Full add-transaction form (wireframe: add-transaction.html).
 * Expense / Income are single rows. A Transfer is stored as a labelled pair
 * (see lib/money.ts) so balances move without inflating income or expenses.
 * There are no payment-method / essential columns in the schema yet, so those
 * choices are recorded in the description text.
 */
export default function TransactionForm({
  accounts,
  initialKind = 'expense',
  onSaved,
}: {
  accounts: FinancialAccount[];
  initialKind?: TransactionFormKind;
  onSaved: () => void;
}) {
  const [kind, setKind] = useState<TransactionFormKind>(initialKind);
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [toAccountId, setToAccountId] = useState(accounts.find((a) => a.id !== accounts[0]?.id)?.id ?? '');
  const [category, setCategory] = useState('');
  const [date, setDate] = useState(todayISO());
  const [paymentMethod, setPaymentMethod] = useState<string>('Cash');
  const [note, setNote] = useState('');
  const [essential, setEssential] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setKind(initialKind);
  }, [initialKind]);

  const fromAccount = accounts.find((a) => a.id === accountId);
  const toAccount = accounts.find((a) => a.id === toAccountId);
  const sameCurrencyTransfer =
    kind !== 'transfer' || !fromAccount || !toAccount || fromAccount.currency === toAccount.currency;
  const categories = kind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError('Enter an amount greater than zero.');
      setBusy(false);
      return;
    }

    const taggedNote = [essential && kind !== 'transfer' ? 'Essential' : '', paymentMethod, note.trim()]
      .filter(Boolean)
      .join(' · ');

    if (kind === 'transfer') {
      if (!accountId || !toAccountId || accountId === toAccountId) {
        setError('Choose the account to transfer from and the account to transfer to.');
        setBusy(false);
        return;
      }
      if (!sameCurrencyTransfer) {
        setError('Transfers must stay in one currency — choose two accounts with the same currency.');
        setBusy(false);
        return;
      }
      const base = { amount: amt, currency: fromAccount?.currency ?? 'UGX', occurred_on: date };
      const rows = [
        {
          ...base,
          account_id: accountId,
          kind: 'expense',
          category: TRANSFER_CATEGORY,
          description: `Transfer to ${toAccount?.name ?? 'another account'}${note.trim() ? ` · ${note.trim()}` : ''}`,
        },
        {
          ...base,
          account_id: toAccountId,
          kind: 'income',
          category: TRANSFER_CATEGORY,
          description: `Transfer from ${fromAccount?.name ?? 'another account'}${note.trim() ? ` · ${note.trim()}` : ''}`,
        },
      ];
      const { error } = await supabase.from('transactions').insert(rows);
      setBusy(false);
      if (error) {
        setError('Could not save the transfer. Please try again.');
        return;
      }
      onSaved();
      return;
    }

    if (!accountId) {
      setError('Choose an account first — add one on the Money screen.');
      setBusy(false);
      return;
    }
    const { error } = await supabase.from('transactions').insert({
      account_id: accountId,
      kind,
      amount: amt,
      currency: fromAccount?.currency ?? 'UGX',
      category: category.trim() || (kind === 'income' ? 'Income' : 'Expense'),
      description: taggedNote,
      occurred_on: date,
    });
    setBusy(false);
    if (error) {
      setError('Could not save the transaction. Please try again.');
      return;
    }
    onSaved();
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <SegTabs
        ariaLabel="Transaction type"
        value={kind}
        onChange={setKind}
        options={[
          { value: 'expense', label: 'Expense' },
          { value: 'income', label: 'Income' },
          { value: 'transfer', label: 'Transfer' },
        ]}
      />

      <div>
        <label className="label" htmlFor="txf-amount">Amount</label>
        <div className="relative">
          <input
            id="txf-amount"
            className="input tabular pr-16 text-xl font-semibold"
            type="number"
            step="0.01"
            min="0"
            required
            autoFocus
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0"
          />
          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-charcoal-400">
            {kind === 'transfer' ? (fromAccount?.currency ?? '') : (fromAccount?.currency ?? '')}
          </span>
        </div>
      </div>

      {kind === 'transfer' ? (
        <>
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label className="label" htmlFor="txf-from">From account</label>
              <select id="txf-from" className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>
                ))}
              </select>
            </div>
            <ArrowRight className="mb-3 h-4 w-4 shrink-0 text-charcoal-300" />
            <div className="flex-1">
              <label className="label" htmlFor="txf-to">To account</label>
              <select id="txf-to" className="input" value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>
                ))}
              </select>
            </div>
          </div>
          <p className="rounded-xl bg-cream-100 px-3.5 py-2.5 text-xs text-charcoal-600">
            A transfer moves money between your accounts. It is <strong>not income or expense</strong>, so it never
            counts in your income, spending or category totals.
          </p>
        </>
      ) : (
        <div>
          <label className="label" htmlFor="txf-account">Account</label>
          <select id="txf-account" className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.name} · {a.currency}</option>
            ))}
          </select>
        </div>
      )}

      {kind !== 'transfer' && (
        <div>
          <label className="label" htmlFor="txf-category">Category</label>
          <input
            id="txf-category"
            className="input"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder={kind === 'income' ? 'Salary' : 'Food'}
            list="txf-categories"
          />
          <datalist id="txf-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="txf-date">Date</label>
          <input id="txf-date" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="txf-payment">Payment method</label>
          <select id="txf-payment" className="input" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="label" htmlFor="txf-note">Note (optional)</label>
        <input id="txf-note" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Market vegetables" />
      </div>

      {kind !== 'transfer' && (
        <label className="flex cursor-pointer items-center justify-between rounded-xl border border-cream-300 px-3.5 py-3" htmlFor="txf-essential">
          <span className="text-sm text-charcoal-800">Essential</span>
          <button
            type="button"
            role="switch"
            aria-checked={essential}
            id="txf-essential"
            onClick={() => setEssential((v) => !v)}
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${essential ? 'bg-sage-600' : 'bg-cream-300'}`}
          >
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${essential ? 'left-[22px]' : 'left-0.5'}`}
            />
          </button>
        </label>
      )}

      {error && <p className="rounded-xl border border-red-100 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
      {!sameCurrencyTransfer && (
        <p className="text-xs text-red-500">Both accounts must use the same currency for a transfer.</p>
      )}
      <button type="submit" className="btn-primary w-full" disabled={busy || accounts.length === 0 || !sameCurrencyTransfer}>
        {busy ? 'Saving…' : kind === 'transfer' ? 'Save transfer' : kind === 'income' ? 'Save income' : 'Save expense'}
      </button>
    </form>
  );
}
