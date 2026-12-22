import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase } from '@/services/supabase';
import { useAuth } from '@/app/providers/AuthProvider';
import type { CategoryBudget, FinancialAccount, Transaction } from '@/types';
import { formatUGX, formatDate, todayISO } from '@/lib/format';
import { filterByCurrency, formatCompact, isTransfer, monthKeyOf, monthLabel, percentChange, shiftMonthKey } from '@/lib/money';
import { fetchAllPages } from '@/lib/pagination';
import { EmptyState, Modal, PageLoader } from '@/components/ui';
import TransactionForm, { EXPENSE_CATEGORIES, type TransactionFormKind } from '@/features/finance/TransactionForm';
import {
  Wallet, Plus, Banknote, Smartphone, Landmark, CircleDollarSign,
  ArrowDownLeft, ArrowUpRight, Trash2, ChevronLeft, ChevronRight, ArrowLeftRight,
} from 'lucide-react';

const ACCOUNT_ICONS = {
  cash: Banknote,
  mobile_money: Smartphone,
  bank: Landmark,
  other: CircleDollarSign,
} as const;

const ACCOUNT_LABELS: Record<FinancialAccount['type'], string> = {
  cash: 'Cash',
  mobile_money: 'Mobile money',
  bank: 'Bank',
  other: 'Other',
};

export default function MoneyPage({
  fullTxRequest,
}: {
  fullTxRequest?: { kind: TransactionFormKind; n: number } | null;
}) {
  const { user, settings } = useAuth();
  const defaultCurrency = settings?.currency ?? 'UGX';

  const [accounts, setAccounts] = useState<FinancialAccount[] | null>(null);
  const [transactions, setTransactions] = useState<Transaction[] | null>(null);
  const [month, setMonth] = useState(() => todayISO().slice(0, 7));
  const [currencyFilter, setCurrencyFilter] = useState<string | null>(null);
  const [accountModal, setAccountModal] = useState(false);
  const [txModalKind, setTxModalKind] = useState<TransactionFormKind | null>(null);
  const [reconciling, setReconciling] = useState<FinancialAccount | null>(null);
  const [budgets, setBudgets] = useState<CategoryBudget[]>([]);
  const [budgetsError, setBudgetsError] = useState(false);
  const [budgetModal, setBudgetModal] = useState<{ category: string; amount: string; existingId?: string } | null>(null);

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (fullTxRequest && fullTxRequest.n > 0) setTxModalKind(fullTxRequest.kind);
  }, [fullTxRequest]);

  async function load() {
    const [accResult, txResult, budResult] = await Promise.allSettled([
      fetchAllPages<FinancialAccount>((from, to) =>
        supabase.from('financial_accounts').select('*').eq('archived', false).order('created_at', { ascending: true }).range(from, to),
      ),
      fetchAllPages<Transaction>((from, to) =>
        supabase.from('transactions').select('*').order('occurred_on', { ascending: false }).order('created_at', { ascending: false }).range(from, to),
      ),
      fetchAllPages<CategoryBudget>((from, to) =>
        supabase.from('category_budgets').select('*').order('category', { ascending: true }).range(from, to),
      ),
    ]);

    setAccounts(accResult.status === 'fulfilled' ? accResult.value : []);
    setTransactions(txResult.status === 'fulfilled' ? txResult.value : []);
    const budErrMessage =
      budResult.status === 'rejected' && budResult.reason instanceof Error ? budResult.reason.message : '';
    setBudgets(budResult.status === 'fulfilled' ? budResult.value : []);
    setBudgetsError(/category_budgets|schema cache|42P01|PGRST205/i.test(budErrMessage));
  }

  const accountById = useMemo(() => new Map((accounts ?? []).map((a) => [a.id, a])), [accounts]);
  const txCurrency = (t: Transaction) => accountById.get(t.account_id)?.currency ?? t.currency ?? defaultCurrency;

  const currencies = useMemo(() => {
    const set = new Set<string>();
    for (const a of accounts ?? []) set.add(a.currency);
    for (const t of transactions ?? []) set.add(txCurrency(t));
    return [...set].sort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accounts, transactions]);

  const activeCurrency = currencyFilter && currencies.includes(currencyFilter)
    ? currencyFilter
    : currencies.includes(defaultCurrency)
      ? defaultCurrency
      : currencies[0] ?? defaultCurrency;

  const balances = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of accounts ?? []) {
      const net = (transactions ?? [])
        .filter((t) => t.account_id === a.id)
        .reduce((s, t) => s + (t.kind === 'income' ? Number(t.amount) : -Number(t.amount)), 0);
      map.set(a.id, Number(a.opening_balance) + net);
    }
    return map;
  }, [accounts, transactions]);

  const inCurrency = (list: Transaction[], cur: string) =>
    filterByCurrency(list, accountById, cur, defaultCurrency);
  const realOnly = (list: Transaction[]) => list.filter((t) => !isTransfer(t));

  const monthReal = useMemo(
    () => realOnly(inCurrency((transactions ?? []).filter((t) => monthKeyOf(t.occurred_on) === month), activeCurrency)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [transactions, month, activeCurrency, accounts],
  );
  const prevMonth = shiftMonthKey(month, -1);
  const prevReal = useMemo(
    () => realOnly(inCurrency((transactions ?? []).filter((t) => monthKeyOf(t.occurred_on) === prevMonth), activeCurrency)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [transactions, prevMonth, activeCurrency, accounts],
  );

  const income = monthReal.filter((t) => t.kind === 'income').reduce((s, t) => s + Number(t.amount), 0);
  const expense = monthReal.filter((t) => t.kind === 'expense').reduce((s, t) => s + Number(t.amount), 0);
  const prevIncome = prevReal.filter((t) => t.kind === 'income').reduce((s, t) => s + Number(t.amount), 0);
  const prevExpense = prevReal.filter((t) => t.kind === 'expense').reduce((s, t) => s + Number(t.amount), 0);

  const categoryTotals = useMemo(() => {
    const sums = new Map<string, number>();
    for (const t of monthReal.filter((x) => x.kind === 'expense')) {
      const name = t.category?.trim() || 'Uncategorised';
      sums.set(name, (sums.get(name) ?? 0) + Number(t.amount));
    }
    return [...sums.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [monthReal]);

  const monthBudgets = useMemo(
    () => budgets.filter((b) => b.month_key === month && b.currency === activeCurrency),
    [budgets, month, activeCurrency],
  );

  const budgetRows = useMemo(() => {
    const spentByCategory = new Map(categoryTotals.map(([name, amount]) => [name, amount]));
    const categories = new Set<string>([
      ...monthBudgets.map((b) => b.category),
      ...categoryTotals.map(([name]) => name),
    ]);
    return [...categories]
      .map((category) => ({
        category,
        budget: monthBudgets.find((b) => b.category === category),
        spent: spentByCategory.get(category) ?? 0,
      }))
      .sort(
        (a, b) =>
          Number(b.budget !== undefined) - Number(a.budget !== undefined) || b.spent - a.spent,
      );
  }, [monthBudgets, categoryTotals]);

  async function deleteBudget(b: CategoryBudget) {
    setBudgets((prev) => prev.filter((x) => x.id !== b.id));
    await supabase.from('category_budgets').delete().eq('id', b.id);
  }

  const monthTransactions = useMemo(
    () => inCurrency((transactions ?? []).filter((t) => monthKeyOf(t.occurred_on) === month), activeCurrency),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [transactions, month, activeCurrency, accounts],
  );

  async function deleteTransaction(t: Transaction) {
    // A transfer is a pair of rows: deleting one side deletes its counterpart too.
    let toDelete = [t];
    if (isTransfer(t)) {
      const counterpart = (transactions ?? []).filter(
        (x) =>
          x.id !== t.id &&
          isTransfer(x) &&
          x.kind !== t.kind &&
          Number(x.amount) === Number(t.amount) &&
          x.occurred_on === t.occurred_on,
      );
      toDelete = [t, ...counterpart];
    }
    const ids = new Set(toDelete.map((x) => x.id));
    setTransactions((prev) => prev?.filter((x) => !ids.has(x.id)) ?? prev);
    await supabase.from('transactions').delete().in('id', [...ids]);
  }

  if (accounts === null || transactions === null) return <PageLoader />;

  const maxCategory = categoryTotals[0]?.[1] ?? 1;

  return (
    <div className="animate-fade-up mx-auto w-full max-w-3xl lg:max-w-5xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl uppercase leading-none tracking-tight text-charcoal-900 md:text-4xl">Money</h1>
        <div className="flex items-center gap-1">
          <button onClick={() => setMonth((m) => shiftMonthKey(m, -1))} className="rounded-lg p-2 text-charcoal-400 hover:bg-white hover:text-charcoal-800" aria-label="Previous month">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <label className="sr-only" htmlFor="money-month">Month</label>
          <input
            id="money-month"
            type="month"
            value={month}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
            className="input w-auto px-2.5 py-1.5 text-xs font-medium"
            aria-label={`Show ${monthLabel(month)}`}
          />
          <button onClick={() => setMonth((m) => shiftMonthKey(m, 1))} className="rounded-lg p-2 text-charcoal-400 hover:bg-white hover:text-charcoal-800" aria-label="Next month">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {currencies.length > 1 && (
        <div className="mb-4 flex gap-2" role="tablist" aria-label="Currency">
          {currencies.map((c) => (
            <button
              key={c}
              role="tab"
              aria-selected={activeCurrency === c}
              onClick={() => setCurrencyFilter(c)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                activeCurrency === c ? 'bg-charcoal-800 text-white' : 'border border-cream-300 bg-white text-charcoal-600 hover:border-charcoal-300'
              }`}
            >
              {c}
            </button>
          ))}
          <span className="self-center text-[11px] text-charcoal-400">Shown separately — no conversion</span>
        </div>
      )}

      {accounts.length === 0 ? (
        <EmptyState
          icon={<Wallet className="h-5 w-5" />}
          title="No accounts yet"
          hint="Add a cash, mobile money or bank account to start tracking your money."
        />
      ) : (
        <>
          <div className="mb-5 grid grid-cols-3 gap-2">
            <div className="card px-4 py-3.5">
              <p className="text-[10px] font-medium uppercase tracking-wide text-charcoal-400">Income</p>
              <p className="tabular mt-1 text-xl font-bold text-sage-700">{formatCompact(income)}</p>
              <p className="tabular mt-0.5 hidden text-[11px] text-charcoal-400 sm:block">{formatUGX(income, activeCurrency)}</p>
            </div>
            <div className="card px-4 py-3.5">
              <p className="text-[10px] font-medium uppercase tracking-wide text-charcoal-400">Expenses</p>
              <p className="tabular mt-1 text-xl font-bold text-charcoal-900">{formatCompact(expense)}</p>
              <p className="tabular mt-0.5 hidden text-[11px] text-charcoal-400 sm:block">{formatUGX(expense, activeCurrency)}</p>
            </div>
            <div className="card px-4 py-3.5">
              <p className="text-[10px] font-medium uppercase tracking-wide text-charcoal-400">Net</p>
              <p className={`tabular mt-1 text-xl font-bold ${income - expense >= 0 ? 'text-sage-700' : 'text-red-500'}`}>
                {income - expense >= 0 ? '+' : '−'}{formatCompact(Math.abs(income - expense))}
              </p>
              <p className="tabular mt-0.5 hidden text-[11px] text-charcoal-400 sm:block">
                {income - expense >= 0 ? '+' : '−'}{formatUGX(Math.abs(income - expense), activeCurrency)}
              </p>
            </div>
          </div>

          <BalanceGauge income={income} expense={expense} currency={activeCurrency} month={month} />

          <section className="card mb-4 p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.07em] text-charcoal-400">
                Budgets · {monthLabel(month)}
              </h2>
              <button
                onClick={() => setBudgetModal({ category: '', amount: '' })}
                className="btn-secondary px-3 py-1.5 text-xs"
                disabled={budgetsError}
              >
                <Plus className="h-3.5 w-3.5" /> Budget
              </button>
            </div>
            {budgetsError ? (
              <p className="rounded-xl bg-cream-50 px-4 py-4 text-sm text-charcoal-500">
                Budgets aren&apos;t enabled yet — apply migration{' '}
                <span className="font-mono text-xs">20261218120000_category_budgets.sql</span> in Supabase, then refresh.
              </p>
            ) : budgetRows.length === 0 ? (
              <p className="rounded-xl bg-cream-50 px-4 py-6 text-center text-sm text-charcoal-400">
                No budgets for {monthLabel(month)} yet. Set one per spending category to watch progress here.
              </p>
            ) : (
              <ul className="space-y-4">
                {budgetRows.map((row) => {
                  const budgetAmount = row.budget ? Number(row.budget.amount) : 0;
                  const over = !!row.budget && row.spent > budgetAmount;
                  const pct = budgetAmount > 0 ? Math.min(row.spent / budgetAmount, 1) : 0;
                  return (
                    <li key={row.category}>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-sm font-medium text-charcoal-800">{row.category}</span>
                        <span className="tabular shrink-0 text-xs text-charcoal-500">
                          {formatUGX(row.spent, activeCurrency)}
                          {row.budget && <> of {formatUGX(budgetAmount, activeCurrency)}</>}
                          {over && (
                            <span className="ml-2 font-semibold text-red-600">
                              Over by {formatUGX(row.spent - budgetAmount, activeCurrency)}
                            </span>
                          )}
                        </span>
                      </div>
                      {row.budget && (
                        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-cream-200">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${Math.max(pct > 0 ? 4 : 0, pct * 100)}%`, backgroundColor: over ? '#DC2626' : '#67875A' }}
                          />
                        </div>
                      )}
                      <div className="mt-1 flex gap-3">
                        {row.budget ? (
                          <>
                            <button
                              onClick={() => setBudgetModal({ category: row.category, amount: String(budgetAmount), existingId: row.budget!.id })}
                              className="text-xs font-medium text-sage-700 hover:text-sage-800"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => deleteBudget(row.budget!)}
                              className="text-xs font-medium text-red-500 hover:text-red-600"
                            >
                              Delete
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => setBudgetModal({ category: row.category, amount: '' })}
                            className="text-xs font-medium text-sage-700 hover:text-sage-800"
                          >
                            Set budget
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <div className="mb-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5">
          <section className="card mb-4 p-4 lg:mb-0">
            <h2 className="mb-4 text-[11px] font-bold uppercase tracking-[0.07em] text-charcoal-400">Spending by category</h2>
            {categoryTotals.length === 0 ? (
              <p className="rounded-xl bg-cream-50 px-4 py-6 text-center text-sm text-charcoal-400">
                No spending recorded in {monthLabel(month)} yet. Categorise expenses to see this breakdown.
              </p>
            ) : (
              <ul className="space-y-3">
                {categoryTotals.map(([name, amount]) => (
                  <li key={name} className="flex items-center gap-3">
                    <span className="w-24 shrink-0 truncate text-sm text-charcoal-800">{name}</span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-cream-200">
                      <div className="h-full rounded-full bg-sage-500/70 transition-all duration-500" style={{ width: `${Math.max(4, (amount / maxCategory) * 100)}%` }} />
                    </div>
                    <span className="tabular w-20 shrink-0 text-right text-xs font-medium text-charcoal-600">{formatUGX(amount, activeCurrency)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="card mb-4 p-4">
            <h2 className="mb-3 text-[11px] font-bold uppercase tracking-[0.07em] text-charcoal-400">Compared with last month</h2>
            <ComparisonRow label="Income" current={income} previous={prevIncome} />
            <ComparisonRow label="Expenses" current={expense} previous={prevExpense} />
          </section>
          </div>

          <section className="card mb-4 p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.07em] text-charcoal-400">Accounts</h2>
              <button onClick={() => setAccountModal(true)} className="btn-secondary px-3 py-1.5 text-xs">
                <Plus className="h-3.5 w-3.5" /> Account
              </button>
            </div>
            <ul className="divide-y divide-cream-200">
              {accounts.map((a) => {
                const Icon = ACCOUNT_ICONS[a.type];
                const balance = balances.get(a.id) ?? Number(a.opening_balance);
                return (
                  <li key={a.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sage-50 text-sage-600">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-charcoal-900">{a.name}</p>
                      <p className="text-xs text-charcoal-400">{ACCOUNT_LABELS[a.type]}</p>
                    </div>
                    <span className={`tabular shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${balance < 0 ? 'bg-red-50 text-red-600' : 'bg-cream-200 text-charcoal-800'}`}>
                      {formatUGX(balance, a.currency)}
                    </span>
                    <button onClick={() => setReconciling(a)} className="shrink-0 text-xs font-medium text-sage-700 hover:text-sage-800">
                      Reconcile
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-[11px] italic text-charcoal-400">Balances are derived from your transactions. Reconcile adjusts an account when the real balance differs.</p>
          </section>

          <div className="mb-5 flex justify-end">
            <button onClick={() => setTxModalKind('expense')} className="btn-primary">
              <Plus className="h-4 w-4" /> Add transaction
            </button>
          </div>

          <section>
            <h2 className="mb-3 text-[11px] font-bold uppercase tracking-[0.07em] text-charcoal-400">
              Transactions · {monthLabel(month)}
            </h2>
            {monthTransactions.length === 0 ? (
              <p className="rounded-xl bg-cream-50 px-4 py-6 text-center text-sm text-charcoal-400">
                Nothing recorded this month. Tap + for a few-seconds expense, or “Add transaction” for the full form.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {monthTransactions.map((t) => {
                  const transfer = isTransfer(t);
                  const isIncome = t.kind === 'income';
                  return (
                    <li key={t.id} className="card group flex items-center gap-3.5 px-4 py-3">
                      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${transfer ? 'bg-cream-200 text-charcoal-600' : isIncome ? 'bg-sage-50 text-sage-600' : 'bg-red-50 text-red-500'}`}>
                        {transfer ? <ArrowLeftRight className="h-4 w-4" /> : isIncome ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-charcoal-900">
                          {t.description || (transfer ? 'Transfer' : isIncome ? 'Income' : 'Expense')}
                          {t.category && (
                            <span className={`ml-2 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${transfer ? 'bg-charcoal-800 text-white' : 'bg-cream-200 text-charcoal-600'}`}>
                              {transfer ? 'Transfer · not income/expense' : t.category}
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-charcoal-400">
                          {accountById.get(t.account_id)?.name ?? 'Account'} · {formatDate(t.occurred_on)}
                        </p>
                      </div>
                      <p className={`tabular shrink-0 text-sm font-semibold ${transfer ? 'text-charcoal-600' : isIncome ? 'text-sage-600' : 'text-charcoal-900'}`}>
                        {transfer ? '' : isIncome ? '+' : '−'}{formatUGX(Number(t.amount), txCurrency(t))}
                      </p>
                      <button
                        onClick={() => deleteTransaction(t)}
                        className="shrink-0 rounded-lg p-1.5 text-charcoal-300 opacity-0 transition-all hover:bg-red-50 hover:text-red-500 group-hover:opacity-100"
                        title={transfer ? 'Delete transfer (both sides)' : 'Delete transaction'}
                        aria-label="Delete transaction"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}

      <Modal open={accountModal} onClose={() => setAccountModal(false)} title="New account">
        <AccountForm currency={defaultCurrency} onSaved={() => { setAccountModal(false); load(); }} />
      </Modal>

      <Modal open={txModalKind !== null} onClose={() => setTxModalKind(null)} title="Add transaction">
        {txModalKind && (
          <TransactionForm
            accounts={accounts ?? []}
            initialKind={txModalKind}
            onSaved={() => { setTxModalKind(null); load(); }}
          />
        )}
      </Modal>

      <Modal open={budgetModal !== null} onClose={() => setBudgetModal(null)} title="Monthly budget">
        {budgetModal && user && (
          <BudgetForm
            userId={user.id}
            month={month}
            currency={activeCurrency}
            initial={budgetModal}
            onSaved={() => { setBudgetModal(null); load(); }}
            onDelete={
              budgetModal.existingId
                ? async () => {
                    const target = budgets.find((b) => b.id === budgetModal.existingId);
                    setBudgetModal(null);
                    if (target) await deleteBudget(target);
                  }
                : undefined
            }
          />
        )}
      </Modal>

      {reconciling && (
        <ReconcileModal
          account={reconciling}
          derivedBalance={balances.get(reconciling.id) ?? Number(reconciling.opening_balance)}
          onClose={() => setReconciling(null)}
          onSaved={() => { setReconciling(null); load(); }}
        />
      )}
    </div>
  );
}

/**
 * Circular monthly-balance gauge (hybrid direction): the ring shows how
 * much of this month's income has been spent; the centre shows the net.
 */
function BalanceGauge({ income, expense, currency, month }: { income: number; expense: number; currency: string; month: string }) {
  const net = income - expense;
  const spentPct = income > 0 ? Math.min(expense / income, 1) : expense > 0 ? 1 : 0;
  const r = 52;
  const circumference = 2 * Math.PI * r;
  const over = expense > income && income > 0;

  return (
    <section className="card mb-4 flex flex-col items-center gap-6 p-4 sm:flex-row">
      <div className="relative h-[132px] w-[132px] shrink-0" role="img" aria-label={`Net ${net >= 0 ? 'positive' : 'negative'} ${formatUGX(Math.abs(net), currency)} this month`}>
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
          <circle cx="60" cy="60" r={r} fill="none" stroke="#F1EEE4" strokeWidth="10" />
          <circle
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke={over ? '#DC2626' : '#67875A'}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - spentPct)}
            style={{ transition: 'stroke-dashoffset 0.6s ease' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[10px] font-medium uppercase tracking-wide text-charcoal-400">Net</span>
          <span className={`tabular text-lg font-bold ${net >= 0 ? 'text-sage-700' : 'text-red-500'}`}>
            {net >= 0 ? '+' : '−'}{formatCompact(Math.abs(net))}
          </span>
          <span className="text-[10px] text-charcoal-400">{currency}</span>
        </div>
      </div>
      <div className="w-full flex-1">
        <h2 className="mb-3 text-[11px] font-bold uppercase tracking-[0.07em] text-charcoal-400">
          Monthly balance · {monthLabel(month)}
        </h2>
        <dl className="space-y-1.5 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-charcoal-500">Income</dt>
            <dd className="tabular font-medium text-charcoal-900">{formatUGX(income, currency)}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-charcoal-500">Expenses</dt>
            <dd className="tabular font-medium text-charcoal-900">{formatUGX(expense, currency)}</dd>
          </div>
        </dl>
        <p className="mt-3 text-xs leading-relaxed text-charcoal-500">
          {income > 0
            ? over
              ? `Spending is ${Math.round((expense / income) * 100)}% of income this month — ${formatUGX(expense - income, currency)} over.`
              : `${Math.round((expense / income) * 100)}% of this month's income spent so far.`
            : expense > 0
              ? 'No income recorded this month yet, but expenses are in.'
              : 'No money recorded this month yet — the ring fills as income and spending land.'}
        </p>
      </div>
    </section>
  );
}

function ComparisonRow({ label, current, previous }: { label: string; current: number; previous: number }) {
  const pct = percentChange(current, previous);
  return (
    <div className="flex items-center gap-3 py-1.5">
      <span className="w-24 shrink-0 text-sm text-charcoal-800">{label}</span>
      <span className="tabular flex-1 text-sm font-medium text-charcoal-900">{formatCompact(current)}</span>
      {pct === null ? (
        <span className="rounded-full border border-cream-300 px-2 py-0.5 text-[11px] text-charcoal-400">
          {previous === 0 && current === 0 ? '—' : 'new'}
        </span>
      ) : (
        <span className={`tabular rounded-full px-2 py-0.5 text-[11px] font-medium ${pct <= 0 ? 'bg-sage-100 text-sage-700' : 'bg-red-50 text-red-600'}`}>
          {pct > 0 ? `+${pct}%` : `${pct}%`}
        </span>
      )}
    </div>
  );
}

function BudgetForm({
  userId,
  month,
  currency,
  initial,
  onSaved,
  onDelete,
}: {
  userId: string;
  month: string;
  currency: string;
  initial: { category: string; amount: string; existingId?: string };
  onSaved: () => void;
  onDelete?: () => void;
}) {
  const [category, setCategory] = useState(initial.category);
  const [amount, setAmount] = useState(initial.amount);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const amt = Number(amount);
    if (!category.trim() || !Number.isFinite(amt) || amt <= 0) {
      setError('Choose a category and enter an amount greater than zero.');
      setBusy(false);
      return;
    }
    const { error } = await supabase.from('category_budgets').upsert(
      {
        user_id: userId,
        category: category.trim(),
        month_key: month,
        amount: amt,
        currency,
      },
      { onConflict: 'user_id,category,month_key,currency' },
    );
    setBusy(false);
    if (error) {
      setError(
        /category_budgets|schema cache|42P01|PGRST205/i.test(error.message)
          ? "Budgets aren't enabled yet — apply migration 20261218120000_category_budgets.sql in Supabase first."
          : 'Could not save the budget. Please try again.',
      );
      return;
    }
    onSaved();
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-charcoal-600">
        Budget for <strong>{monthLabel(month)}</strong> · {currency}
      </p>
      <div>
        <label className="label" htmlFor="bud-category">Category</label>
        <input
          id="bud-category"
          className="input"
          required
          disabled={!!initial.existingId}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="Food"
          list="bud-categories"
        />
        <datalist id="bud-categories">
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </div>
      <div>
        <label className="label" htmlFor="bud-amount">Monthly limit ({currency})</label>
        <input
          id="bud-amount"
          className="input tabular"
          type="number"
          step="0.01"
          min="0"
          required
          autoFocus
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0"
        />
      </div>
      {error && <p className="rounded-xl border border-red-100 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
      <button type="submit" className="btn-primary w-full" disabled={busy}>
        {busy ? 'Saving…' : 'Save budget'}
      </button>
      {initial.existingId && onDelete && (
        <button type="button" onClick={onDelete} className="w-full text-center text-sm font-medium text-red-500 hover:text-red-600">
          Delete budget
        </button>
      )}
    </form>
  );
}

function AccountForm({ currency, onSaved }: { currency: string; onSaved: () => void }) {
  const [name, setName] = useState('');
  const [type, setType] = useState<FinancialAccount['type']>('cash');
  const [accountCurrency, setAccountCurrency] = useState(currency);
  const [opening, setOpening] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase.from('financial_accounts').insert({
      name: name.trim(),
      type,
      opening_balance: Number(opening) || 0,
      currency: accountCurrency,
    });
    setBusy(false);
    if (error) { setError('Could not save the account. Please try again.'); return; }
    onSaved();
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label className="label" htmlFor="acc-name">Account name</label>
        <input id="acc-name" className="input" required value={name} onChange={(e) => setName(e.target.value)} placeholder="MTN Mobile Money" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="acc-type">Type</label>
          <select id="acc-type" className="input" value={type} onChange={(e) => setType(e.target.value as FinancialAccount['type'])}>
            <option value="cash">Cash</option>
            <option value="mobile_money">Mobile money</option>
            <option value="bank">Bank</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="acc-currency">Currency</label>
          <select id="acc-currency" className="input" value={accountCurrency} onChange={(e) => setAccountCurrency(e.target.value)}>
            {['UGX', 'USD', 'EUR', 'GBP', 'KES'].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
      </div>
      <div>
        <label className="label" htmlFor="acc-opening">Opening balance</label>
        <input id="acc-opening" className="input tabular" type="number" step="0.01" value={opening} onChange={(e) => setOpening(e.target.value)} placeholder="0" />
      </div>
      {error && <p className="rounded-xl border border-red-100 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
      <button type="submit" className="btn-primary w-full" disabled={busy}>Add account</button>
    </form>
  );
}

function ReconcileModal({
  account,
  derivedBalance,
  onClose,
  onSaved,
}: {
  account: FinancialAccount;
  derivedBalance: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [actual, setActual] = useState(String(derivedBalance));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const actualNum = Number(actual);
    if (!Number.isFinite(actualNum)) {
      setError('Enter the real current balance.');
      setBusy(false);
      return;
    }
    // Balances are derived (opening + transactions), so reconciling adjusts
    // the opening balance by the difference.
    const newOpening = Number(account.opening_balance) + (actualNum - derivedBalance);
    const { error } = await supabase.from('financial_accounts').update({ opening_balance: newOpening }).eq('id', account.id);
    setBusy(false);
    if (error) { setError('Could not reconcile. Please try again.'); return; }
    onSaved();
  }

  return (
    <Modal open onClose={onClose} title={`Reconcile ${account.name}`}>
      <form onSubmit={submit} className="space-y-4">
        <p className="text-sm text-charcoal-600">
          Derived balance: <strong className="tabular">{formatUGX(derivedBalance, account.currency)}</strong>.
          If the real balance is different, enter it below and the difference will be applied.
        </p>
        <div>
          <label className="label" htmlFor="rec-actual">Real balance ({account.currency})</label>
          <input id="rec-actual" className="input tabular" type="number" step="0.01" required value={actual} onChange={(e) => setActual(e.target.value)} />
        </div>
        {error && <p className="rounded-xl border border-red-100 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p>}
        <button type="submit" className="btn-primary w-full" disabled={busy}>Reconcile account</button>
      </form>
    </Modal>
  );
}
