import { describe, expect, it } from 'vitest';
import { amountMinor, email, pagination } from './index.ts';

describe('shared validation primitives', () => {
  it('normalises emails', () => {
    expect(email.parse(' Amina@Example.COM ')).toBe('amina@example.com');
  });

  it('rejects non-positive amounts', () => {
    expect(amountMinor.safeParse(0).success).toBe(false);
    expect(amountMinor.safeParse(-5).success).toBe(false);
    expect(amountMinor.safeParse(1200).success).toBe(true);
  });

  it('defaults pagination to a limit of 50', () => {
    expect(pagination.parse({})).toEqual({ limit: 50 });
  });
});
