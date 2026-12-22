import { describe, expect, it } from 'vitest';
import { buildCalendarIcs, type CalendarFeedEvent } from './calendar';

const fixedNow = new Date('2026-12-22T10:00:00.000Z');

function event(overrides: Partial<CalendarFeedEvent> = {}): CalendarFeedEvent {
  return {
    id: 'evt-1',
    title: 'Dentist appointment',
    notes: '',
    event_date: '2026-12-25',
    start_time: null,
    end_time: null,
    ...overrides,
  };
}

describe('buildCalendarIcs', () => {
  it('builds a valid calendar shell for an empty feed', () => {
    const ics = buildCalendarIcs([], fixedNow);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('VERSION:2.0');
    expect(ics).toContain('X-WR-TIMEZONE:Africa/Kampala');
    expect(ics).toContain('END:VCALENDAR');
    expect(ics.endsWith('\r\n')).toBe(true);
  });

  it('renders all-day events with an exclusive next-day DTEND', () => {
    const ics = buildCalendarIcs([event()], fixedNow);
    expect(ics).toContain('UID:evt-1@myday');
    expect(ics).toContain('DTSTAMP:20261222T100000Z');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261225');
    expect(ics).toContain('DTEND;VALUE=DATE:20261226');
    expect(ics).toContain('SUMMARY:Dentist appointment');
  });

  it('renders timed events as floating local times', () => {
    const ics = buildCalendarIcs(
      [event({ start_time: '09:30:00', end_time: '10:15:00' })],
      fixedNow,
    );
    expect(ics).toContain('DTSTART:20261225T093000');
    expect(ics).toContain('DTEND:20261225T101500');
  });

  it('uses the start time as DTEND when no end time is set', () => {
    const ics = buildCalendarIcs([event({ start_time: '18:00' })], fixedNow);
    expect(ics).toContain('DTSTART:20261225T180000');
    expect(ics).toContain('DTEND:20261225T180000');
  });

  it('escapes commas, semicolons, backslashes and newlines in text', () => {
    const ics = buildCalendarIcs(
      [event({ title: 'Lunch, with Sam; bring "quotes"', notes: 'Line one\nLine two \\ done' })],
      fixedNow,
    );
    expect(ics).toContain('SUMMARY:Lunch\\, with Sam\\; bring "quotes"');
    expect(ics).toContain('DESCRIPTION:Line one\\nLine two \\\\ done');
  });

  it('rolls all-day month and year boundaries correctly', () => {
    const ics = buildCalendarIcs([event({ event_date: '2026-12-31' })], fixedNow);
    expect(ics).toContain('DTSTART;VALUE=DATE:20261231');
    expect(ics).toContain('DTEND;VALUE=DATE:20270101');
  });
});
