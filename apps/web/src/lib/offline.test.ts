import { beforeEach, describe, expect, it, vi } from 'vitest';

const upsert = vi.fn();

// offline.ts imports the Supabase client from '@/services/supabase'.
vi.mock('@/services/supabase', () => ({
  supabase: {
    from: () => ({ upsert }),
  },
}));

const { enqueue, flushQueue, readQueue } = await import('./offline');

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class MemoryStorage {
  private store = new Map<string, string>();
  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  clear(): void {
    this.store.clear();
  }
}

beforeEach(() => {
  vi.stubGlobal('localStorage', new MemoryStorage());
  upsert.mockReset();
  upsert.mockResolvedValue({ error: null });
});

describe('enqueue', () => {
  it('injects a client uuid into the payload when none is given', () => {
    enqueue('tasks', { title: 'Buy milk' });
    const [entry] = readQueue();
    expect(entry.payload.id).toMatch(UUID_RE);
    expect(entry.id).toBe(entry.payload.id);
  });

  it('preserves a caller-provided id', () => {
    const id = crypto.randomUUID();
    enqueue('tasks', { id, title: 'Buy milk' });
    expect(readQueue()[0].payload.id).toBe(id);
  });
});

describe('flushQueue', () => {
  it('upserts by id and clears synced entries', async () => {
    enqueue('activities', { title: 'Walk' });
    const synced = await flushQueue();
    expect(synced).toBe(1);
    expect(upsert).toHaveBeenCalledTimes(1);
    const [payload, opts] = upsert.mock.calls[0];
    expect(payload.id).toMatch(UUID_RE);
    expect(opts).toEqual({ onConflict: 'id' });
    expect(readQueue()).toEqual([]);
  });

  it('keeps failed entries and retries with the same id (no duplicates)', async () => {
    enqueue('journal_entries', { entry_date: '2026-12-12', title: '', content: 'hi' });
    const queuedId = readQueue()[0].payload.id;

    upsert.mockResolvedValueOnce({ error: { message: 'Failed to fetch' } });
    expect(await flushQueue()).toBe(0);
    expect(readQueue()).toHaveLength(1);

    expect(await flushQueue()).toBe(1);
    const retriedPayload = upsert.mock.calls[1][0];
    expect(retriedPayload.id).toBe(queuedId);
    expect(readQueue()).toEqual([]);
  });
});
