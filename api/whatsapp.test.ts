import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { isDuplicateMessage, parseMessage, verifyWhatsAppSignature } from './whatsapp';

describe('parseMessage', () => {
  it('parses expenses with comma amounts and categories', () => {
    expect(parseMessage('expense 12000 food')).toEqual({ kind: 'expense', amount: 12000, category: 'Food' });
    expect(parseMessage('Expense 1,500 transport')).toEqual({ kind: 'expense', amount: 1500, category: 'Transport' });
  });

  it('parses income with a default category', () => {
    expect(parseMessage('income 50000')).toEqual({ kind: 'income', amount: 50000, category: 'Income' });
    expect(parseMessage('income 2,000,000 salary')).toEqual({ kind: 'income', amount: 2000000, category: 'Salary' });
  });

  it('parses tasks and strips due keywords from the title', () => {
    expect(parseMessage('task Pay rent tomorrow')).toEqual({ kind: 'task', title: 'Pay rent', due: 'tomorrow' });
    expect(parseMessage('task Call mum today')).toEqual({ kind: 'task', title: 'Call mum', due: 'today' });
    expect(parseMessage('task Buy milk')).toEqual({ kind: 'task', title: 'Buy milk', due: null });
  });

  it('falls back to journal for free text and strips the journal prefix', () => {
    expect(parseMessage('Today felt calm and focused')).toEqual({ kind: 'journal', content: 'Today felt calm and focused' });
    expect(parseMessage('journal Grateful for the rain')).toEqual({ kind: 'journal', content: 'Grateful for the rain' });
  });
});

describe('isDuplicateMessage', () => {
  it('deduplicates repeated Meta message ids', () => {
    expect(isDuplicateMessage('wamid.test-1')).toBe(false);
    expect(isDuplicateMessage('wamid.test-1')).toBe(true);
    expect(isDuplicateMessage('wamid.test-2')).toBe(false);
    expect(isDuplicateMessage(undefined)).toBe(false);
  });
});

describe('verifyWhatsAppSignature', () => {
  const secret = 'test-app-secret';
  const body = Buffer.from(JSON.stringify({ hello: 'world' }));

  it('accepts a correctly signed payload', () => {
    const sig = 'sha256=' + createHmac('sha256', secret).update(body).digest('hex');
    expect(verifyWhatsAppSignature(body, sig, secret)).toBe(true);
  });

  it('rejects tampered bodies and malformed headers', () => {
    const sig = 'sha256=' + createHmac('sha256', secret).update(body).digest('hex');
    expect(verifyWhatsAppSignature(Buffer.from('{"hello":"tampered"}'), sig, secret)).toBe(false);
    expect(verifyWhatsAppSignature(body, undefined, secret)).toBe(false);
    expect(verifyWhatsAppSignature(body, 'sha256=deadbeef', secret)).toBe(false);
  });
});
