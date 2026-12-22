import { describe, expect, it, vi } from 'vitest';
import { fetchAllPages } from './pagination';

describe('fetchAllPages', () => {
  it('pages until a short page is returned', async () => {
    const total = 7;
    const makeQuery = vi.fn(async (from: number, to: number) => {
      const end = Math.min(to, total - 1);
      return {
        data: from > end ? [] : Array.from({ length: end - from + 1 }, (_, i) => from + i),
        error: null,
      };
    });

    const rows = await fetchAllPages<number>(makeQuery, 3);

    expect(rows).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(makeQuery.mock.calls).toEqual([
      [0, 2],
      [3, 5],
      [6, 8],
    ]);
  });

  it('propagates page errors', async () => {
    const makeQuery = vi.fn(async () => ({ data: null, error: { message: 'boom' } }));
    await expect(fetchAllPages(makeQuery, 3)).rejects.toEqual({ message: 'boom' });
  });
});
