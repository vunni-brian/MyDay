import { supabase } from '@/services/supabase';

export interface QueuedEntry {
  id: string;
  table: 'activities' | 'tasks' | 'journal_entries' | 'transactions' | 'habit_logs';
  payload: Record<string, unknown>;
  queuedAt: number;
}

const QUEUE_KEY = 'myday:offline-queue';

function newId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  // RFC 4122 v4 fallback for environments without crypto.randomUUID.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function readQueue(): QueuedEntry[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as QueuedEntry[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(queue: QueuedEntry[]) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // Storage full/unavailable — never crash the app over the offline queue.
    console.warn('MyDay: could not persist offline queue');
  }
}

/**
 * Queues a row for later sync. The payload always carries a stable
 * client-generated `id` (preserved when the caller provides one) so that
 * flushing can upsert by id and a retry after a partial failure can never
 * create a duplicate row.
 */
export function enqueue(table: QueuedEntry['table'], payload: Record<string, unknown>) {
  const id = typeof payload.id === 'string' && payload.id ? payload.id : newId();
  const queue = readQueue();
  queue.push({
    id,
    table,
    payload: { ...payload, id },
    queuedAt: Date.now(),
  });
  writeQueue(queue);
}

export function queueSize(): number {
  return readQueue().length;
}

export interface FlushOptions {
  /** Per-entry retry attempts before giving up for this flush. Default 3. */
  maxAttempts?: number;
  /** Base backoff delay in ms; doubles each attempt (with jitter). Default 500. */
  baseDelayMs?: number;
  /** Injectable sleep for tests. */
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Flushes queued entries in order with per-entry exponential backoff
 * (500ms → 1s → 2s …, capped, jittered) so a flaky connection doesn't
 * hammer the server. Entries that still fail stay queued for the next
 * flush (sign-in / reconnect). Returns how many entries were synced.
 */
export async function flushQueue(options: FlushOptions = {}): Promise<number> {
  const maxAttempts = options.maxAttempts ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 500;
  const sleep = options.sleep ?? defaultSleep;

  const queue = readQueue();
  if (queue.length === 0) return 0;

  const remaining: QueuedEntry[] = [];
  let synced = 0;

  for (const entry of queue) {
    let done = false;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const { error } = await supabase.from(entry.table).upsert(entry.payload, {
          onConflict: 'id',
        });
        if (error) throw error;
        done = true;
        break;
      } catch {
        if (attempt < maxAttempts) {
          const capped = Math.min(baseDelayMs * 2 ** (attempt - 1), 8000);
          await sleep(capped + Math.random() * capped * 0.25);
        }
      }
    }
    if (done) synced += 1;
    else remaining.push(entry);
  }

  writeQueue(remaining);
  return synced;
}

/**
 * Upserts a full row now, or queues it when offline / on network error.
 * Used for toggle-style updates (task/activity completion) where the
 * caller holds the complete row, so an offline retry is a safe upsert.
 * Returns true when saved or queued, false on a non-network rejection.
 */
export async function updateOrQueue(
  table: QueuedEntry['table'],
  payload: Record<string, unknown>,
): Promise<boolean> {
  if (navigator.onLine) {
    const { error } = await supabase.from(table).upsert(payload, { onConflict: 'id' });
    if (!error) return true;
    if (!/failed to fetch|network|load failed/i.test(error.message ?? '')) return false;
  }
  enqueue(table, payload);
  return true;
}

export function clearQueue() {
  try {
    localStorage.removeItem(QUEUE_KEY);
  } catch {
    // storage unavailable — nothing to clear
  }
}
