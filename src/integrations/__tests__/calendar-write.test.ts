import { afterEach, describe, expect, it, vi } from 'vitest';

import { CalendarAuthError, deleteEvent, patchBody, patchEvent, timeOnDate } from '../google-calendar';

const D = '2026-12-13';
const local = (h: number, m = 0) => new Date(2026, 11, 13, h, m).toISOString();

describe('timeOnDate', () => {
  it('reads 12- and 24-hour times', () => {
    expect(timeOnDate(D, '9:30 AM')).toBe(local(9, 30));
    expect(timeOnDate(D, '930pm')).toBe(local(21, 30));
    expect(timeOnDate(D, '2 pm')).toBe(local(14));
    expect(timeOnDate(D, '12:00 AM')).toBe(local(0));
    expect(timeOnDate(D, '12 pm')).toBe(local(12));
    expect(timeOnDate(D, '14:05')).toBe(local(14, 5));
  });
  it('rejects nonsense', () => {
    for (const bad of ['', 'noon', '25:00', '9:75', '13 pm', '0 am']) expect(timeOnDate(D, bad)).toBeNull();
  });
});

describe('calendar writes', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('patches title, time and place on the event', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const p = { title: ' Gym ', start: local(9), end: local(10), location: ' 1 Main St ' };
    await patchEvent('tok', 'abc_123', p);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://www.googleapis.com/calendar/v3/calendars/primary/events/abc_123');
    expect(init.method).toBe('PATCH');
    expect(init.headers.Authorization).toBe('Bearer tok');
    expect(JSON.parse(init.body)).toEqual(JSON.parse(JSON.stringify(patchBody(p))));
    expect(JSON.parse(init.body)).toMatchObject({ summary: 'Gym', location: '1 Main St', start: { dateTime: local(9) } });
  });

  it('leaves times out when not given', () => {
    expect(patchBody({ title: 'A', location: '' })).toEqual({ summary: 'A', location: '' });
  });

  it('deletes the event and maps errors', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    await deleteEvent('tok', 'abc');
    expect(fetchMock.mock.calls[0][1].method).toBe('DELETE');

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 403 }));
    await expect(deleteEvent('tok', 'abc')).rejects.toBeInstanceOf(CalendarAuthError);
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 410 }));
    await expect(deleteEvent('tok', 'abc')).rejects.toThrow('no longer in your Google Calendar');
  });
});
