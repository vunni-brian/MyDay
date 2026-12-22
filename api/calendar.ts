/**
 * Live calendar subscription feed (iCalendar).
 *
 * GET /api/calendar.ics?token=<per-user feed token>
 *
 * Resolves the token to a user via user_settings.calendar_feed_token,
 * loads every calendar event for that user from Supabase with the
 * service-role key (server-only), and renders a standards-compliant
 * .ics document. Calendar clients (Google, Apple, Outlook) poll this
 * URL and stay in sync automatically after subscribing.
 *
 * Required env (Vercel project env, production):
 *   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 */
import type { IncomingMessage, ServerResponse } from 'node:http';

export interface CalendarFeedEvent {
  id: string;
  title: string;
  notes: string;
  event_date: string;
  start_time: string | null;
  end_time: string | null;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n|\n|\r/g, '\\n');
}

function foldLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;

  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;
  let limit = 75;

  for (const char of line) {
    const charBytes = encoder.encode(char).length;
    if (currentBytes + charBytes > limit) {
      chunks.push(current);
      current = ' ' + char;
      currentBytes = 1 + charBytes;
      limit = 75;
    } else {
      current += char;
      currentBytes += charBytes;
    }
  }
  if (current) chunks.push(current);
  return chunks.join('\r\n');
}

function dateOnly(isoDate: string): string {
  return isoDate.replace(/-/g, '');
}

function localDateTime(isoDate: string, time: string): string {
  const hhmm = time.slice(0, 5).replace(':', '');
  return `${dateOnly(isoDate)}T${hhmm}00`;
}

function nextDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const next = new Date(y, (m ?? 1) - 1, (d ?? 1) + 1);
  const mm = String(next.getMonth() + 1).padStart(2, '0');
  const dd = String(next.getDate()).padStart(2, '0');
  return `${next.getFullYear()}${mm}${dd}`;
}

function stamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function buildCalendarIcs(events: CalendarFeedEvent[], now = new Date()): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MyDay//Calendar Feed//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:MyDay',
    'X-WR-TIMEZONE:Africa/Kampala',
  ];

  for (const event of events) {
    lines.push('BEGIN:VEVENT');
    lines.push(foldLine(`UID:${event.id}@myday`));
    lines.push(`DTSTAMP:${stamp(now)}`);

    if (event.start_time) {
      lines.push(`DTSTART:${localDateTime(event.event_date, event.start_time)}`);
      lines.push(
        `DTEND:${event.end_time ? localDateTime(event.event_date, event.end_time) : localDateTime(event.event_date, event.start_time)}`,
      );
    } else {
      lines.push('DTSTART;VALUE=DATE:' + dateOnly(event.event_date));
      lines.push('DTEND;VALUE=DATE:' + nextDate(event.event_date));
    }

    lines.push(foldLine(`SUMMARY:${escapeIcsText(event.title)}`));
    if (event.notes.trim()) lines.push(foldLine(`DESCRIPTION:${escapeIcsText(event.notes)}`));
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

async function sbFetch(path: string, init: RequestInit = {}): Promise<{ ok: boolean; data: unknown }> {
  const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: serviceKey as string,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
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

async function fetchAllEvents(userId: string): Promise<CalendarFeedEvent[]> {
  const events: CalendarFeedEvent[] = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { ok, data } = await sbFetch(
      `calendar_events?select=id,title,notes,event_date,start_time,end_time&user_id=eq.${encodeURIComponent(userId)}&order=event_date.asc&order=start_time.asc&limit=${pageSize}&offset=${from}`,
    );
    if (!ok || !Array.isArray(data)) throw new Error('event load failed');
    events.push(...(data as CalendarFeedEvent[]));
    if (data.length < pageSize) return events;
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'calendar feed not configured' }));
    return;
  }

  const url = new URL(req.url ?? '/', 'http://localhost');
  const token = url.searchParams.get('token') ?? '';
  if (!token) {
    res.statusCode = 401;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'missing feed token' }));
    return;
  }

  try {
    const settingsRes = await sbFetch(
      `user_settings?select=id&calendar_feed_token=eq.${encodeURIComponent(token)}&limit=1`,
    );
    const settingsRows = Array.isArray(settingsRes.data) ? settingsRes.data : [];
    const userId = (settingsRows[0] as { id?: string } | undefined)?.id;
    if (!settingsRes.ok || !userId) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'invalid feed token' }));
      return;
    }

    const events = await fetchAllEvents(userId);
    const ics = buildCalendarIcs(events);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Disposition', 'inline; filename="myday-calendar.ics"');
    res.end(ics);
  } catch {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'could not build calendar feed' }));
  }
}
