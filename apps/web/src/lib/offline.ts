import { supabase } from '@/services/supabase';

export interface QueuedEntry {
  id: string;
  table: 'activities' | 'tasks' | 'journal_entries' | 'transactions' | 'habit_logs';
  payload: Record<string, unknown>;
  queuedAt: number;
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

function queueKey(ownerId: string | null | undefined): string {
  return ownerId ? `myday:offline-queue:${ownerId}` : 'myday:offline-queue:anonymous';
}

export function readQueue(ownerId?: string | null): QueuedEntry[] {
  if (!ownerId) return [];
  try {
    const raw = localStorage.getItem(queueKey(ownerId));
    return raw ? (JSON.parse(raw) as QueuedEntry[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(ownerId: string, queue: QueuedEntry[]) {
  try {
    localStorage.setItem(queueKey(ownerId), JSON.stringify(queue));
  } catch {
    // Storage full/unavailable — never crash the app over the offline queue.
    console.warn('MyDay: could not persist offline queue');
  }
}

/**
 * Queues a row for later sync under the current user's partition. The
 * payload always carries a stable client-generated `id` (preserved when
 * the caller provides one) so flushing can upsert by id and a retry after
 * a partial failure can never create a duplicate row.
 */
export function enqueue(
  table: QueuedEntry['table'],
  payload: Record<string, unknown>,
  ownerId?: string | null,
): boolean {
  if (!ownerId) return false;
  const id = typeof payload.id === 'string' && payload.id ? payload.id : newId();
  const queue = readQueue(ownerId);
  queue.push({
    id,
    table,
    payload: { ...payload, id },
    queuedAt: Date.now(),
  });
  writeQueue(ownerId, queue);
  return true;
}

export function queueSize(ownerId?: string | null): number {
  return readQueue(ownerId).length;
}

function mergeRemainingAfterFlush(
  current: QueuedEntry[],
  snapshot: QueuedEntry[],
  failed: QueuedEntry[],
): QueuedEntry[] {
  const runningIds = new Set(snapshot.map((entry) => entry.id + ':' + entry.queuedAt));
  const failedIds = new Set(failed.map((entry) => entry.id + ':' + entry.queuedAt));
  const newlyQueued = current.filter((entry) => {
    const identity = entry.id + ':' + entry.queuedAt;
    return !runningIds.has(identity) && !failedIds.has(identity);
  });
  return [...failed, ...newlyQueued];
}

let activeFlush: Promise<number> | null = null;

/**
 * Flushes only the supplied user's queue in order with per-entry
 * exponential backoff. The in-memory lock prevents concurrent flushes,
 * and entries added while this flush runs are merged back instead of
 * being overwritten. Returns how many entries were synced.
 */
export function flushQueue(ownerId?: string | null, options: FlushOptions = {}): Promise<number> {
  if (!ownerId) return Promise.resolve(0);
  if (activeFlush) return activeFlush;

  activeFlush = (async () => {
    const maxAttempts = options.maxAttempts ?? 3;
    const baseDelayMs = options.baseDelayMs ?? 500;
    const sleep = options.sleep ?? defaultSleep;

    const snapshot = readQueue(ownerId);
    if (snapshot.length === 0) return 0;

    const failed: QueuedEntry[] = [];
    let synced = 0;

    for (const entry of snapshot) {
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
      else failed.push(entry);
    }

    writeQueue(ownerId, mergeRemainingAfterFlush(readQueue(ownerId), snapshot, failed));
    return synced;
  })().finally(() => {
    activeFlush = null;
  });

  return activeFlush;
}

/** Removes every per-user queue and journal-draft partition on this device. */
export function clearQueue(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key?.startsWith('myday:offline-queue:') || key?.startsWith('myday:journal:draft:')) {
        keys.push(key);
      }
    }
    for (const key of keys) localStorage.removeItem(key);
  } catch {
    // storage unavailable — nothing to clear
  }
}

/**
 * Removes queued entries (and legacy unpartitioned entries) that belong
 * to someone other than ownerId. A null/unknown owner is deliberately a
 * no-op: during startup the restored session may not be known yet, and
 * pruning then would delete the signed-in user's pending entries.
 */
export function pruneForeignQueues(ownerId: string | null | undefined): void {
  if (!ownerId) return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key === 'myday:offline-queue' || key?.startsWith('myday:offline-queue:')) keys.push(key);
    }
    for (const key of keys) {
      if (key !== queueKey(ownerId)) localStorage.removeItem(key);
    }
  } catch {
    // storage unavailable — nothing to prune
  }
}

/**
 * Upserts a full row now, or queues it under ownerId when offline / on
 * network error. Returns true when saved or queued, false on a
 * non-network rejection or when no owner is available.
 */
export async function updateOrQueue(
  table: QueuedEntry['table'],
  payload: Record<string, unknown>,
  ownerId?: string | null,
): Promise<boolean> {
  if (!ownerId) return false;
  if (navigator.onLine) {
    const { error } = await supabase.from(table).upsert(payload, { onConflict: 'id' });
    if (!error) return true;
    if (!/failed to fetch|network|load failed/i.test(error.message ?? '')) return false;
  }
  return enqueue(table, payload, ownerId);
}
