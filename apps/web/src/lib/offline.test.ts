import { beforeEach, describe, expect, it, vi } from 'vitest';

const upsert = vi.fn();

// offline.ts imports the Supabase client from '@/services/supabase'.
vi.mock('@/services/supabase', () => ({
  supabase: {
    from: () => ({ upsert }),
  },
}));

const { clearQueue, enqueue, flushQueue, pruneForeignQueues, readQueue } = await import('./offline');

const USER_A = 'user-a';
const USER_B = 'user-b';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class MemoryStorage {
  private store = new Map<string, string>();
  get length(): number {
    return this.store.size;
  }
  key(index: number): string | null {
    return [...this.store.keys()][index] ?? null;
  }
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
    expect(enqueue('tasks', { title: 'Buy milk' }, USER_A)).toBe(true);
    const [entry] = readQueue(USER_A);
    expect(entry.payload.id).toMatch(UUID_RE);
    expect(entry.id).toBe(entry.payload.id);
  });

  it('preserves a caller-provided id', () => {
    const id = crypto.randomUUID();
    enqueue('tasks', { id, title: 'Buy milk' }, USER_A);
    expect(readQueue(USER_A)[0].payload.id).toBe(id);
  });

  it('does not queue entries without an owner', () => {
    expect(enqueue('tasks', { title: 'Unowned' }, null)).toBe(false);
    expect(readQueue(null)).toEqual([]);
    expect(readQueue(USER_A)).toEqual([]);
  });

  it('partitions entries by user', () => {
    enqueue('tasks', { title: 'A task' }, USER_A);
    enqueue('tasks', { title: 'B task' }, USER_B);
    expect(readQueue(USER_A).map((e) => e.payload.title)).toEqual(['A task']);
    expect(readQueue(USER_B).map((e) => e.payload.title)).toEqual(['B task']);
  });
});

describe('flushQueue', () => {
  it('upserts by id and clears synced entries', async () => {
    enqueue('activities', { title: 'Walk' }, USER_A);
    const synced = await flushQueue(USER_A);
    expect(synced).toBe(1);
    expect(upsert).toHaveBeenCalledTimes(1);
    const [payload, opts] = upsert.mock.calls[0];
    expect(payload.id).toMatch(UUID_RE);
    expect(opts).toEqual({ onConflict: 'id' });
    expect(readQueue(USER_A)).toEqual([]);
  });

  it('keeps failed entries and retries with the same id (no duplicates)', async () => {
    enqueue('journal_entries', { entry_date: '2026-12-12', title: '', content: 'hi' }, USER_A);
    const queuedId = readQueue(USER_A)[0].payload.id;

    const noSleep = async () => undefined;
    upsert.mockResolvedValue({ error: { message: 'Failed to fetch' } });
    expect(await flushQueue(USER_A, { maxAttempts: 1, sleep: noSleep })).toBe(0);
    expect(readQueue(USER_A)).toHaveLength(1);

    upsert.mockResolvedValue({ error: null });
    expect(await flushQueue(USER_A, { maxAttempts: 1, sleep: noSleep })).toBe(1);
    const retriedPayload = upsert.mock.calls[upsert.mock.calls.length - 1][0];
    expect(retriedPayload.id).toBe(queuedId);
    expect(readQueue(USER_A)).toEqual([]);
  });

  it('retries with exponential backoff within one flush', async () => {
    enqueue('tasks', { title: 'Retry me' }, USER_A);
    const sleeps: number[] = [];
    const sleep = async (ms: number) => {
      sleeps.push(ms);
    };

    upsert
      .mockResolvedValueOnce({ error: { message: 'Failed to fetch' } })
      .mockResolvedValueOnce({ error: { message: 'Failed to fetch' } })
      .mockResolvedValueOnce({ error: null });

    expect(await flushQueue(USER_A, { maxAttempts: 3, baseDelayMs: 100, sleep })).toBe(1);
    expect(upsert).toHaveBeenCalledTimes(3);
    expect(sleeps).toHaveLength(2);
    expect(sleeps[0]).toBeGreaterThanOrEqual(100);
    expect(sleeps[0]).toBeLessThanOrEqual(125);
    expect(sleeps[1]).toBeGreaterThanOrEqual(200);
    expect(sleeps[1]).toBeLessThanOrEqual(250);
    expect(readQueue(USER_A)).toEqual([]);
  });

  it('preserves entries queued while a flush is running', async () => {
    enqueue('tasks', { title: 'First' }, USER_A);
    upsert.mockImplementationOnce(async () => {
      enqueue('tasks', { title: 'Added during flush' }, USER_A);
      return { error: null };
    });

    expect(await flushQueue(USER_A)).toBe(1);
    expect(readQueue(USER_A).map((e) => e.payload.title)).toEqual(['Added during flush']);
  });

  it('only flushes the requested user partition', async () => {
    enqueue('tasks', { title: 'A task' }, USER_A);
    enqueue('tasks', { title: 'B task' }, USER_B);

    expect(await flushQueue(USER_A)).toBe(1);
    expect(readQueue(USER_A)).toEqual([]);
    expect(readQueue(USER_B).map((e) => e.payload.title)).toEqual(['B task']);
  });
});

describe('queue cleanup', () => {
  it('does nothing when the owner is unknown (session still restoring)', () => {
    enqueue('tasks', { title: 'A task' }, USER_A);
    localStorage.setItem('myday:offline-queue', JSON.stringify([{ legacy: true }]));

    pruneForeignQueues(null);
    pruneForeignQueues(undefined);
    pruneForeignQueues('');

    expect(readQueue(USER_A)).toHaveLength(1);
    expect(localStorage.getItem('myday:offline-queue')).toBe('[{"legacy":true}]');
  });

  it('prunes foreign partitions when a different user owns the device', () => {
    enqueue('tasks', { title: 'A task' }, USER_A);
    enqueue('tasks', { title: 'B task' }, USER_B);
    localStorage.setItem('myday:offline-queue', JSON.stringify([{ legacy: true }]));

    pruneForeignQueues(USER_A);

    expect(readQueue(USER_A)).toHaveLength(1);
    expect(readQueue(USER_B)).toEqual([]);
    expect(localStorage.getItem('myday:offline-queue')).toBeNull();
  });

  it('clearQueue removes queue and journal partitions', () => {
    enqueue('tasks', { title: 'A task' }, USER_A);
    localStorage.setItem(`myday:journal:draft:${USER_A}:new-2026-12-12`, '{}');

    clearQueue();

    expect(readQueue(USER_A)).toEqual([]);
    expect(localStorage.getItem(`myday:journal:draft:${USER_A}:new-2026-12-12`)).toBeNull();
  });
});
