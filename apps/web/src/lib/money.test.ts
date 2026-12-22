import { describe, expect, it } from 'vitest';
import type { FinancialAccount, Transaction } from '@/types';
import { filterByCurrency, transactionCurrency } from './money';

const accounts = new Map<string, FinancialAccount>([
  [
    'acc-ugx',
    {
      id: 'acc-ugx',
      name: 'Cash',
      type: 'cash',
      currency: 'UGX',
      opening_balance: 0,
      archived: false,
      created_at: '2026-01-01T00:00:00Z',
    },
  ],
  [
    'acc-usd',
    {
      id: 'acc-usd',
      name: 'USD bank',
      type: 'bank',
      currency: 'USD',
      opening_balance: 0,
      archived: false,
      created_at: '2026-01-01T00:00:00Z',
    },
  ],
]);

function tx(id: string, account_id: string, currency: string, amount: number): Transaction {
  return {
    id,
    account_id,
    kind: 'expense',
    amount,
    currency,
    category: 'Food',
    description: '',
    occurred_on: '2026-12-12',
    created_at: '2026-12-12T00:00:00Z',
  };
}

describe('transaction currency helpers', () => {
  it('prefers the account currency over the stored transaction currency', () => {
    expect(transactionCurrency(tx('1', 'acc-usd', 'UGX', 10), accounts, 'UGX')).toBe('USD');
  });

  it('falls back to the transaction/default currency for unknown accounts', () => {
    expect(transactionCurrency(tx('2', 'missing', 'KES', 10), accounts, 'UGX')).toBe('KES');
    expect(transactionCurrency(tx('3', 'missing', '', 10), accounts, 'UGX')).toBe('UGX');
  });

  it('filters rows to exactly one currency', () => {
    const rows = [
      tx('1', 'acc-ugx', 'UGX', 100),
      tx('2', 'acc-usd', 'USD', 25),
      tx('3', 'missing', 'USD', 5),
    ];
    expect(filterByCurrency(rows, accounts, 'USD', 'UGX').map((r) => r.id)).toEqual(['2', '3']);
    expect(filterByCurrency(rows, accounts, 'UGX', 'UGX').map((r) => r.id)).toEqual(['1']);
  });
});
