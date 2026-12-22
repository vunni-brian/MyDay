import type { Transaction } from '@/types';

export type AccountCurrencySource = { id: string; currency: string };

/**
 * Transfers have no `kind` of their own in the schema (only income/expense),
 * so a transfer is stored as a labelled pair of rows with this category and
 * is excluded from income/expense totals, category charts and comparisons.
 * Account balances still move correctly: money leaves one account and
 * arrives in the other.
 */
export const TRANSFER_CATEGORY = 'Transfer';

export function isTransfer(tx: Pick<Transaction, 'category'>): boolean {
  return tx.category === TRANSFER_CATEGORY;
}

/** Resolves a transaction's currency from its account, falling back to the row/default. */
export function transactionCurrency(
  tx: Transaction,
  accountsById: ReadonlyMap<string, AccountCurrencySource>,
  fallback: string,
): string {
  const accountCurrency = accountsById.get(tx.account_id)?.currency?.trim();
  if (accountCurrency) return accountCurrency;
  const rowCurrency = tx.currency?.trim();
  return rowCurrency ? rowCurrency : fallback;
}

/** Filters to one currency. Amounts in different currencies are never summed together. */
export function filterByCurrency<T extends Transaction>(
  rows: T[],
  accountsById: ReadonlyMap<string, AccountCurrencySource>,
  currency: string,
  fallback: string,
): T[] {
  return rows.filter((tx) => transactionCurrency(tx, accountsById, fallback) === currency);
}

/** Compact stat formatting like the wireframes: 12000 -> "12k", 340000 -> "340k". */
export function formatCompact(amount: number): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  const trim = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1).replace(/\.0$/, ''));
  if (abs >= 1_000_000) return `${sign}${trim(abs / 1_000_000)}M`;
  if (abs >= 1_000) return `${sign}${trim(abs / 1_000)}k`;
  return `${sign}${trim(abs)}`;
}

export function monthKeyOf(isoDate: string): string {
  return isoDate.slice(0, 7);
}

/** Shift a `yyyy-mm` key by whole months. */
export function shiftMonthKey(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
}

/** Percentage change from previous to current, or null when there is no baseline. */
export function percentChange(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}
