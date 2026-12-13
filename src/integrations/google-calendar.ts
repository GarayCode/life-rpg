import type { MissionTemplate } from '@/game/missions';
import type { StatKey } from '@/hud/palette';

/**
 * Read and edit access to calendar events. The app only ever edits or deletes events it imported
 * into Today's Missions, and only when you tap Edit or Delete on one.
 */
export const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events';

export type CalendarEvent = {
  id: string;
  title: string;
  /** ISO date-time; absent for all-day events. */
  start?: string;
  end?: string;
  location?: string;
  allDay: boolean;
  declined: boolean;
  cancelled: boolean;
};

/** Subset of the Google Calendar API v3 event resource that we read. */
type ApiEvent = {
  id: string;
  status?: string;
  summary?: string;
  location?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  attendees?: { self?: boolean; responseStatus?: string }[];
};

export function parseEvent(e: ApiEvent): CalendarEvent {
  return {
    id: e.id,
    title: (e.summary ?? '').trim() || 'Untitled event',
    start: e.start?.dateTime,
    end: e.end?.dateTime,
    location: e.location?.trim() || undefined,
    allDay: !e.start?.dateTime,
    declined: !!e.attendees?.some((a) => a.self && a.responseStatus === 'declined'),
    cancelled: e.status === 'cancelled',
  };
}

/** Local midnight-to-midnight bounds for a YYYY-MM-DD date, as RFC 3339 strings. */
export function dayBounds(date: string): { timeMin: string; timeMax: string } {
  const [y, m, d] = date.split('-').map(Number);
  return { timeMin: new Date(y, m - 1, d).toISOString(), timeMax: new Date(y, m - 1, d + 1).toISOString() };
}

export class CalendarAuthError extends Error {}

/** Today's events from the user's primary calendar. */
export async function fetchDayEvents(accessToken: string, date: string): Promise<CalendarEvent[]> {
  const { timeMin, timeMax } = dayBounds(date);
  const params = new URLSearchParams({ timeMin, timeMax, singleEvents: 'true', orderBy: 'startTime', maxResults: '50' });
  const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 401 || res.status === 403) throw new CalendarAuthError(`Google Calendar refused access (${res.status})`);
  if (!res.ok) throw new Error(`Google Calendar error ${res.status}`);
  const body = (await res.json()) as { items?: ApiEvent[] };
  return (body.items ?? []).map(parseEvent);
}

const eventUrl = (eventId: string) => `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`;

async function check(res: Response, what: string) {
  if (res.status === 401) throw new CalendarAuthError(`Google Calendar refused access (${res.status})`);
  if (res.status === 403) throw new CalendarAuthError(`Google Calendar didn't allow ${what}. Reconnect Calendar and allow editing.`);
  if (res.status === 404 || res.status === 410) throw new Error('That event is no longer in your Google Calendar.');
  if (!res.ok) throw new Error(`Google Calendar error ${res.status}`);
}

/** Times are optional: left out, the event keeps its own (so multi-day events aren't reshaped by a title edit). */
export type EventPatch = { title: string; start?: string; end?: string; location: string };

/** Event body for a PATCH: title, times (ISO, with the device's time zone) and place. */
export function patchBody(p: EventPatch) {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return {
    summary: p.title.trim(),
    location: p.location.trim(),
    ...(p.start && p.end ? { start: { dateTime: p.start, timeZone }, end: { dateTime: p.end, timeZone } } : {}),
  };
}

/** Changes an event's title, time and place in the user's primary calendar. */
export async function patchEvent(accessToken: string, eventId: string, p: EventPatch): Promise<void> {
  const res = await fetch(eventUrl(eventId), {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(patchBody(p)),
  });
  await check(res, 'editing');
}

/** Deletes an event from the user's primary calendar. Guests are not emailed. */
export async function deleteEvent(accessToken: string, eventId: string): Promise<void> {
  const res = await fetch(eventUrl(eventId), { method: 'DELETE', headers: { Authorization: `Bearer ${accessToken}` } });
  await check(res, 'deleting');
}

/**
 * Today at a typed time: "9:30", "9:30 AM", "930pm", "14:00", "2 pm". Returns an ISO string, or null
 * if it can't be read.
 */
export function timeOnDate(date: string, text: string): string | null {
  const m = text.trim().toLowerCase().match(/^(\d{1,2})(?::?(\d{2}))?\s*([ap])?\.?m?\.?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (min > 59) return null;
  if (m[3]) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (m[3] === 'p' ? 12 : 0);
  } else if (h > 23) return null;
  const [y, mo, d] = date.split('-').map(Number);
  return new Date(y, mo - 1, d, h, min).toISOString();
}

const KEYWORDS: [StatKey, RegExp][] = [
  ['health', /\b(gym|workout|run|yoga|doctor|dentist|physio|therapy|clinic|swim|hike|training|pilates)\b/i],
  ['money', /\b(bank|bills?|budget|tax(es)?|accountant|invoice|payday|rent|insurance|financ\w*)\b/i],
  ['skills', /\b(class|lesson|study|course|lecture|practice|tutor\w*|workshop|exam|learn\w*)\b/i],
];

/** Guess which stat an appointment builds; anything unmatched counts as Reputation (showing up). */
export function statForEvent(title: string): StatKey {
  return KEYWORDS.find(([, re]) => re.test(title))?.[0] ?? 'reputation';
}

/** 20 XP plus 10 per half hour, capped at 60. */
export function xpForEvent(e: CalendarEvent): number {
  if (!e.start || !e.end) return 20;
  const minutes = Math.max(0, (Date.parse(e.end) - Date.parse(e.start)) / 60_000);
  return Math.min(60, 20 + 10 * Math.floor(minutes / 30));
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  return `${h % 12 || 12}:${m} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Timed, accepted, non-cancelled events become calendar hustles. */
export function eventsToHustles(events: CalendarEvent[]): MissionTemplate[] {
  return events
    .filter((e) => !e.allDay && !e.declined && !e.cancelled)
    .map((e) => ({
      id: `cal:${e.id}`,
      stat: statForEvent(e.title),
      tier: 'hustle' as const,
      title: e.title,
      xp: xpForEvent(e),
      startsAt: e.start,
      endsAt: e.end,
      ...(e.location ? { location: e.location } : {}),
    }));
}
