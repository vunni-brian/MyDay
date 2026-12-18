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

/**
 * Flushes queued entries in order. Entries that fail stay queued for the
 * next attempt. Returns how many entries were synced.
 */
export async function flushQueue(): Promise<number> {
  const queue = readQueue();
  if (queue.length === 0) return 0;

  const remaining: QueuedEntry[] = [];
  let synced = 0;

  for (const entry of queue) {
    try {
      const { error } = await supabase.from(entry.table).upsert(entry.payload, {
        onConflict: 'id',
      });
      if (error) throw error;
      synced += 1;
    } catch {
      remaining.push(entry);
    }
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
