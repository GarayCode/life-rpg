import { describe, expect, it } from 'vitest';

import { INITIAL_STATE, expireMissions, reducer } from '@/data/state';

import { eventsToHustles, isPastEvent, parseEvent, statForEvent, xpForEvent } from '../google-calendar';

const D = '2026-12-07';
const timed = (id: string, summary: string, start: string, end: string, extra = {}) =>
  parseEvent({ id, summary, start: { dateTime: start }, end: { dateTime: end }, ...extra });

describe('calendar parsing', () => {
  it('maps keywords to stats, defaulting to Reputation', () => {
    expect(statForEvent('Gym with Alex')).toBe('health');
    expect(statForEvent('Dentist')).toBe('health');
    expect(statForEvent('Call the bank')).toBe('money');
    expect(statForEvent('Spanish class')).toBe('skills');
    expect(statForEvent('Dinner with Jo')).toBe('reputation');
  });
  it('scales XP with length, 20 to 60', () => {
    expect(xpForEvent(timed('a', 'x', '2026-12-07T10:00:00Z', '2026-12-07T10:15:00Z'))).toBe(20);
    expect(xpForEvent(timed('a', 'x', '2026-12-07T10:00:00Z', '2026-12-07T11:00:00Z'))).toBe(40);
    expect(xpForEvent(timed('a', 'x', '2026-12-07T10:00:00Z', '2026-12-07T18:00:00Z'))).toBe(60);
  });
  it('skips all-day, declined and cancelled events', () => {
    const events = [
      timed('1', 'Gym', '2026-12-07T10:00:00Z', '2026-12-07T11:00:00Z'),
      parseEvent({ id: '2', summary: 'Holiday', start: { date: D }, end: { date: '2026-12-08' } }),
      timed('3', 'Meeting', '2026-12-07T12:00:00Z', '2026-12-07T13:00:00Z', { attendees: [{ self: true, responseStatus: 'declined' }] }),
      timed('4', 'Lunch', '2026-12-07T12:00:00Z', '2026-12-07T13:00:00Z', { status: 'cancelled' }),
    ];
    expect(eventsToHustles(events).map((h) => h.id)).toEqual(['cal:1']);
  });
  it('names untitled events', () => {
    expect(parseEvent({ id: 'x' }).title).toBe('Untitled event');
  });
});

describe('importCalendar', () => {
  const gym = eventsToHustles([timed('1', 'Gym', '2026-12-07T10:00:00Z', '2026-12-07T11:00:00Z')]);
  const both = eventsToHustles([
    timed('1', 'Gym', '2026-12-07T10:00:00Z', '2026-12-07T11:00:00Z'),
    timed('2', 'Dinner', '2026-12-07T19:00:00Z', '2026-12-07T21:00:00Z'),
  ]);
  it('adds appointments as active optional hustles without duplicates', () => {
    let s = reducer(INITIAL_STATE, { type: 'importCalendar', date: D, hustles: both });
    s = reducer(s, { type: 'importCalendar', date: D, hustles: both });
    expect(s.missions).toHaveLength(2);
    expect(s.missions.every((m) => m.optional && m.status === 'active')).toBe(true);
  });
  it('drops unfinished appointments removed from the calendar but keeps completed ones', () => {
    let s = reducer(INITIAL_STATE, { type: 'importCalendar', date: D, hustles: both });
    s = reducer(s, { type: 'completeMission', date: D, id: 'cal:1' });
    s = reducer(s, { type: 'importCalendar', date: D, hustles: [] });
    expect(s.missions.map((m) => m.id)).toEqual(['cal:1']);
    expect(s.totalXp).toBe(40);
  });
  it('lets missed appointments lapse, not fail', () => {
    let s = reducer(INITIAL_STATE, { type: 'importCalendar', date: D, hustles: gym });
    s = expireMissions(s, '2026-12-08');
    expect(s.missions[0].status).toBe('lapsed');
  });
});

describe('isPastEvent', () => {
  const now = Date.parse('2026-12-16T15:00:00Z');
  it('is past once the end time has gone by', () => {
    expect(isPastEvent({ startsAt: '2026-12-16T13:00:00Z', endsAt: '2026-12-16T14:00:00Z' }, now)).toBe(true);
  });
  it('is not past while the appointment is still running', () => {
    expect(isPastEvent({ startsAt: '2026-12-16T14:30:00Z', endsAt: '2026-12-16T15:30:00Z' }, now)).toBe(false);
  });
  it('falls back to the start time without an end, and ignores untimed missions', () => {
    expect(isPastEvent({ startsAt: '2026-12-16T14:00:00Z' }, now)).toBe(true);
    expect(isPastEvent({}, now)).toBe(false);
  });
});
