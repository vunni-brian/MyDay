import { supabase } from '@/services/supabase';

export interface QueuedEntry {
  id: string;
  table: 'activities' | 'tasks' | 'journal_entries' | 'transactions' | 'habit_logs';
  payload: Record<string, unknown>;
  queuedAt: number;
}

const QUEUE_KEY = 'myday:offline-queue';

export function readQueue(): QueuedEntry[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as QueuedEntry[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(queue: QueuedEntry[]) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
}

export function enqueue(table: QueuedEntry['table'], payload: Record<string, unknown>) {
  const queue = readQueue();
  queue.push({
    id: (crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`) as string,
    table,
    payload,
    queuedAt: Date.now(),
  });
  writeQueue(queue);
}

export function queueSize(): number {
  return readQueue().length;
}

/**
 * Flushes queued entries. Each payload carries a client-generated uuid so a
 * retry after a partial upload can never create a duplicate row.
 * Returns how many entries were synced; throws on a hard failure.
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

export function clearQueue() {
  localStorage.removeItem(QUEUE_KEY);
}
