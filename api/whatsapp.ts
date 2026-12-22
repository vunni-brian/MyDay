/**
 * WhatsApp incoming-message webhook (Vercel serverless function).
 *
 * Meta POSTs every message sent to the MyDay WhatsApp number here.
 * Verified with the app-secret HMAC, the sender's phone is resolved to a
 * MyDay user via whatsapp_links, and simple commands are parsed:
 *
 *   expense 12000 food      -> expense transaction (first active account)
 *   income 50000 salary     -> income transaction
 *   task Pay rent tomorrow  -> task (due tomorrow; "today" also works)
 *   anything else           -> journal entry with the raw text
 *
 * Unlinked numbers can link by sending the 6-digit code generated in
 * MyDay Settings → WhatsApp.
 *
 * Required env (Vercel project env, production — never in git):
 *   WHATSAPP_VERIFY_TOKEN, WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID,
 *   WHATSAPP_APP_SECRET, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { waitUntil } from '@vercel/functions';

type Env = {
  verifyToken?: string;
  accessToken?: string;
  phoneNumberId?: string;
  appSecret?: string;
  supabaseUrl?: string;
  serviceKey?: string;
};

function env(): Env {
  return {
    verifyToken: process.env.WHATSAPP_VERIFY_TOKEN,
    accessToken: process.env.WHATSAPP_ACCESS_TOKEN,
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID,
    appSecret: process.env.WHATSAPP_APP_SECRET,
    supabaseUrl: process.env.SUPABASE_URL?.replace(/\/$/, ''),
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  };
}

export function verifyWhatsAppSignature(rawBody: Buffer, signatureHeader: string | undefined, appSecret: string): boolean {
  if (!signatureHeader?.startsWith('sha256=')) return false;
  const expected = createHmac('sha256', appSecret).update(rawBody).digest('hex');
  const given = signatureHeader.slice('sha256='.length);
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

export type ParsedMessage =
  | { kind: 'expense' | 'income'; amount: number; category: string }
  | { kind: 'task'; title: string; due: 'today' | 'tomorrow' | null }
  | { kind: 'journal'; content: string };

export function parseMessage(rawText: string): ParsedMessage {
  const text = rawText.trim();
  const lower = text.toLowerCase();

  const money = lower.match(/^(expense|income)\b[^\d]*([\d][\d,]*(?:\.\d+)?)\s*(.*)$/);
  if (money) {
    const amount = Number.parseFloat(money[2].replace(/,/g, ''));
    if (Number.isFinite(amount) && amount > 0) {
      const category = money[3].trim();
      return {
        kind: money[1] as 'expense' | 'income',
        amount,
        category: category ? category.charAt(0).toUpperCase() + category.slice(1) : money[1] === 'income' ? 'Income' : 'Expense',
      };
    }
  }

  const task = text.match(/^task\b\s*(.*)$/is);
  if (task && task[1].trim()) {
    let title = task[1].trim();
    let due: 'today' | 'tomorrow' | null = null;
    if (/\btomorrow\b/i.test(title)) {
      due = 'tomorrow';
      title = title.replace(/\btomorrow\b/i, '').trim();
    } else if (/\btoday\b/i.test(title)) {
      due = 'today';
      title = title.replace(/\btoday\b/i, '').trim();
    }
    return { kind: 'task', title: title.replace(/\s+/g, ' '), due };
  }

  const journal = text.match(/^journal\b\s*(.*)$/is);
  return { kind: 'journal', content: (journal ? journal[1] : text).trim() };
}

function kampalaDate(addDays = 0): string {
  const d = new Date(Date.now() + addDays * 86400000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Kampala',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/**
 * Meta may redeliver the same webhook. Dedupe by message id using a
 * per-instance in-memory set (best-effort across serverless instances;
 * entries expire after 10 minutes). Message ids are globally unique.
 */
const seenMessageIds = new Map<string, number>();
const SEEN_TTL_MS = 10 * 60 * 1000;

export function isDuplicateMessage(id: string | undefined): boolean {
  if (!id) return false;
  const now = Date.now();
  for (const [key, ts] of seenMessageIds) {
    if (now - ts > SEEN_TTL_MS) seenMessageIds.delete(key);
  }
  if (seenMessageIds.has(id)) return true;
  seenMessageIds.set(id, now);
  return false;
}

async function sbFetch(e: Env, path: string, init: RequestInit = {}): Promise<{ ok: boolean; data: unknown }> {
  const res = await fetch(`${e.supabaseUrl}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: e.serviceKey as string,
      Authorization: `Bearer ${e.serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { ok: res.ok, data };
}

async function sendWhatsApp(e: Env, toPhoneDigits: string, body: string): Promise<void> {
  await fetch(`https://graph.facebook.com/v25.0/${e.phoneNumberId}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${e.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: toPhoneDigits,
      type: 'text',
      text: { body },
    }),
  }).catch(() => undefined);
}

async function handleMessage(e: Env, fromDigits: string, rawText: string): Promise<string> {
  const phoneE164 = `+${fromDigits}`;
  const text = rawText.trim();
  if (!text) return 'Send me an expense, task or journal line to save it in MyDay.';

  const linkRes = await sbFetch(
    e,
    `whatsapp_links?select=*&phone_e164=eq.${encodeURIComponent(phoneE164)}&limit=1`,
  );
  const link = Array.isArray(linkRes.data) ? (linkRes.data[0] as Record<string, unknown> | undefined) : undefined;

  // Linking: a pending row + a message matching the 6-digit code.
  if (link && link.code_hash && !link.linked_at) {
    const code = text.replace(/\s+/g, '');
    const expired = link.code_expires_at ? new Date(String(link.code_expires_at)).getTime() < Date.now() : true;
    if (!expired && /^\d{6}$/.test(code) && sha256Hex(code) === String(link.code_hash)) {
      await sbFetch(e, `whatsapp_links?id=eq.${link.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ linked_at: new Date().toISOString(), code_hash: null, code_expires_at: null }),
      });
      return 'MyDay connected ✓\n\nSend e.g.:\n• expense 12000 food\n• task Pay rent tomorrow\n• any text to journal it';
    }
    return 'That code doesn’t match or has expired. Generate a new one in MyDay → Settings → WhatsApp, then send it here.';
  }

  if (!link?.linked_at) {
    return 'This number isn’t linked to a MyDay account yet. In MyDay go to Settings → WhatsApp, enter your number, generate a code, then send that code here.';
  }

  const userId = String(link.user_id);
  const parsed = parseMessage(text);

  if (parsed.kind === 'expense' || parsed.kind === 'income') {
    const accRes = await sbFetch(
      e,
      `financial_accounts?select=id,currency,name&user_id=eq.${userId}&archived=eq.false&order=created_at.asc&limit=1`,
    );
    const account = Array.isArray(accRes.data) && accRes.data.length > 0
      ? (accRes.data[0] as { id: string; currency?: string; name?: string })
      : null;
    if (!account) {
      return 'No money account yet. Open MyDay → Money → New account, then try that again.';
    }
    const ins = await sbFetch(e, 'transactions', {
      method: 'POST',
      body: JSON.stringify({
        user_id: userId,
        account_id: account.id,
        kind: parsed.kind,
        amount: parsed.amount,
        currency: account.currency ?? 'UGX',
        category: parsed.category,
        description: 'via WhatsApp',
        occurred_on: kampalaDate(),
      }),
    });
    if (!ins.ok) return 'Could not save that — please try again in the app.';
    return `Saved ${parsed.kind}: ${parsed.amount.toLocaleString('en-US')} ${account.currency ?? 'UGX'} · ${parsed.category} (${account.name ?? 'account'})`;
  }

  if (parsed.kind === 'task') {
    const dueDate = parsed.due === 'today' ? kampalaDate() : parsed.due === 'tomorrow' ? kampalaDate(1) : null;
    const ins = await sbFetch(e, 'tasks', {
      method: 'POST',
      body: JSON.stringify({ user_id: userId, title: parsed.title, due_date: dueDate, priority: 'medium' }),
    });
    if (!ins.ok) return 'Could not save that task — please try again in the app.';
    return `Task saved: ${parsed.title}${dueDate ? ` (due ${dueDate})` : ''}`;
  }

  if (parsed.kind !== 'journal') return 'Could not save that — please try again in the app.';

  const ins = await sbFetch(e, 'journal_entries', {
    method: 'POST',
    body: JSON.stringify({ user_id: userId, entry_date: kampalaDate(), title: '', content: parsed.content }),
  });
  if (!ins.ok) return 'Could not save that journal entry — please try again in the app.';
  return 'Journal saved for today ✓';
}

function readRawBody(req: { on: (ev: string, cb: (chunk: Buffer) => void) => void }): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

interface WhatsAppWebhookPayload {
  entry?: {
    changes?: {
      value?: {
        messages?: { id?: string; type?: string; from?: string; text?: { body?: string } }[];
      };
    }[];
  }[];
}

type WebhookRequestLike = {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  headers: Record<string, string | string[] | undefined>;
  on: (ev: string, cb: (chunk: Buffer) => void) => void;
};

type WebhookResponseLike = {
  status: (code: number) => { json: (body: unknown) => unknown; send: (body: string) => unknown };
};

export default async function handler(req: WebhookRequestLike, res: WebhookResponseLike): Promise<void> {
  const e = env();
  const configured = Boolean(e.verifyToken && e.accessToken && e.phoneNumberId && e.appSecret && e.supabaseUrl && e.serviceKey);

  if (req.method === 'GET') {
    // Meta webhook verification handshake.
    const mode = req.query?.['hub.mode'];
    const token = req.query?.['hub.verify_token'];
    const challenge = req.query?.['hub.challenge'];
    if (configured && mode === 'subscribe' && token === e.verifyToken && challenge) {
      res.status(200).send(String(challenge));
      return;
    }
    res.status(configured ? 403 : 503).json({ error: configured ? 'verification failed' : 'whatsapp not configured' });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method not allowed' });
    return;
  }

  if (!configured) {
    res.status(503).json({ error: 'whatsapp not configured' });
    return;
  }

  const rawBody = await readRawBody(req);
  const signatureHeader = req.headers?.['x-hub-signature-256'];
  const signature = Array.isArray(signatureHeader) ? signatureHeader[0] : signatureHeader;
  if (!verifyWhatsAppSignature(rawBody, signature, e.appSecret as string)) {
    res.status(401).json({ error: 'invalid signature' });
    return;
  }

  let payload: WhatsAppWebhookPayload;
  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    res.status(400).json({ error: 'invalid json' });
    return;
  }

  // Always ack Meta fast; keep processing alive after the response on
  // Vercel, then save to Supabase and reply within the 24h window.
  res.status(200).json({ received: true });

  waitUntil(
    (async () => {
      const entries = payload?.entry ?? [];
      for (const entry of entries) {
        const changes = entry?.changes ?? [];
        for (const change of changes) {
          const messages = change?.value?.messages ?? [];
          for (const msg of messages) {
            if (msg?.type !== 'text' || !msg.from || !msg.text?.body) continue;
            if (isDuplicateMessage(msg.id)) continue;
            try {
              const reply = await handleMessage(e, String(msg.from), String(msg.text.body));
              await sendWhatsApp(e, String(msg.from), reply);
            } catch {
              await sendWhatsApp(e, String(msg.from), 'Something went wrong saving that — please try again in the app.');
            }
          }
        }
      }
    })(),
  );
}
