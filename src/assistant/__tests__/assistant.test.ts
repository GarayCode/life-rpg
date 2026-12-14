import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({ supabase: null }));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => {} } }));

import { computeDaily } from '@/data/daily';
import { INITIAL_STATE, reducer, type GameState } from '@/data/state';
import type { Mission } from '@/game/missions';

import { defaultView, eveningDebrief, morningBriefing, timeOf } from '../briefing';
import { applyActions, chatContext, cleanActions, localReply } from '../chat';
import { distanceM, placesNearby } from '../nearby';
import { busyBlocks, estimateMinutes, openSlots, planDay, toMin } from '../schedule';

const today = '2026-12-14';
const tomorrow = '2026-12-15';
const m = (over: Partial<Mission>): Mission => ({
  id: `custom:${Math.random().toString(36).slice(2)}`,
  stat: 'health',
  tier: 'hustle',
  title: 'Mission',
  xp: 30,
  acceptedOn: today,
  dueOn: today,
  status: 'active',
  ...over,
});
const st = (missions: Mission[], extra: Partial<GameState> = {}): GameState => ({ ...INITIAL_STATE, missions, ...extra });

describe('morning briefing', () => {
  it('lists open missions in time order with stops and a route', () => {
    const s = st([
      m({ id: 'a', title: 'Groceries', location: '123 Main St, Springfield', dueTime: '17:00' }),
      m({ id: 'b', title: 'Gym', dueTime: '07:00', focus: true }),
      m({ id: 'c', title: 'Read', status: 'completed' }),
      m({ id: 'd', title: 'Old', acceptedOn: '2026-12-13' }),
    ]);
    const b = morningBriefing(s, today, new Date(2026, 11, 14, 7, 0), null);
    expect(b.greeting).toBe('Good morning');
    expect(b.agenda.map((a) => a.title)).toEqual(['Gym', 'Groceries']);
    expect(b.stops).toEqual(['123 Main St, Springfield']);
    expect(b.routeUrl).toContain('google.com/maps/dir');
    expect(b.summary).toBe('2 missions on the board · 1 in your Top 3 · 1 stop · first at 7:00 AM.');
    expect(b.weather).toBeNull();
  });

  it('uses the calendar start time', () => {
    const start = new Date(2026, 11, 14, 9, 30).toISOString();
    expect(timeOf({ startsAt: start })).toBe('09:30');
  });

  it('opens on the debrief in the evening', () => {
    expect(defaultView(8)).toBe('morning');
    expect(defaultView(19)).toBe('evening');
  });
});

describe('evening debrief', () => {
  it('sums XP, splits done and open, and previews tomorrow', () => {
    const s = st(
      [
        m({ id: 'a', title: 'Gym', status: 'completed', earnedXp: 60 }),
        m({ id: 'custom:b', title: 'Taxes' }),
        m({ id: 'cal:c', title: 'Dentist', acceptedOn: tomorrow, dueOn: tomorrow, startsAt: new Date(2026, 11, 15, 10).toISOString() }),
      ],
      { routines: [{ id: 'r', title: 'Stretch', stat: 'health', xp: 20, rule: { kind: 'daily' }, startsOn: today }] },
    );
    const d = eveningDebrief(s, today, computeDaily(s, today));
    expect(d.xp).toBe(60);
    expect(d.goalsHit).toEqual(['health']);
    expect(d.done.map((x) => x.title)).toEqual(['Gym']);
    expect(d.carrying).toEqual(['Taxes']);
    expect(d.tomorrow.routines).toEqual(['Stretch']);
    expect(d.tomorrow.booked.map((x) => x.title)).toEqual(['Dentist']);
    expect(d.verdict).toMatch(/Some progress/);
  });
});

describe('smart scheduling', () => {
  it('finds gaps around busy blocks', () => {
    expect(openSlots([{ start: 600, end: 660 }], 480, 1260, 10)).toEqual([
      { start: 480, end: 590 },
      { start: 670, end: 1260 },
    ]);
  });

  it('estimates length from the title, XP and checklist', () => {
    expect(estimateMinutes({ title: 'Practice guitar 45 min', xp: 30 })).toBe(45);
    expect(estimateMinutes({ title: 'Deep clean 2 hours', xp: 30 })).toBe(120);
    expect(estimateMinutes({ title: 'Call mom', xp: 30 })).toBe(30);
    expect(estimateMinutes({ title: 'Taxes', xp: 80, subtasks: [{ id: '1', title: 'a' }, { id: '2', title: 'b' }] })).toBe(80);
  });

  it('fits untimed missions around appointments, Top 3 first', () => {
    const ms = [
      m({ id: 'cal:x', title: 'Meeting', startsAt: new Date(2026, 11, 14, 9).toISOString(), endsAt: new Date(2026, 11, 14, 10).toISOString() }),
      m({ id: 'a', title: 'Laundry', xp: 20 }),
      m({ id: 'b', title: 'Report', xp: 30, focus: true }),
    ];
    expect(busyBlocks(ms)).toEqual([{ start: 540, end: 600 }]);
    const plan = planDay(ms, toMin('08:00'));
    expect(plan.placed).toEqual([
      { id: 'b', title: 'Report', dueTime: '08:15', minutes: 30 },
      { id: 'a', title: 'Laundry', dueTime: '10:10', minutes: 30 },
    ]);
  });

  it('leaves missions that do not fit before the day ends', () => {
    const plan = planDay([m({ title: 'Paint the house 3 hours' })], toMin('19:00'));
    expect(plan.placed).toEqual([]);
    expect(plan.unplaced).toEqual(['Paint the house 3 hours']);
  });
});

describe('nearby', () => {
  it('measures distance and announces each place once', () => {
    const here = { lat: 40.0, lng: -75.0 };
    expect(Math.round(distanceM(here, { lat: 40.001, lng: -75.0 }))).toBe(111);
    const places = [
      { key: 'a', title: 'Groceries', place: 'Store', at: { lat: 40.001, lng: -75.0 } },
      { key: 'b', title: 'Far', place: 'Far', at: { lat: 41, lng: -75 } },
    ];
    expect(placesNearby(here, places, new Set()).map((p) => p.key)).toEqual(['a']);
    expect(placesNearby(here, places, new Set(['a']))).toEqual([]);
  });
});

describe('assistant chat', () => {
  it('keeps only valid actions that point at real missions', () => {
    const refs = new Map([['m1', {}]]);
    const out = cleanActions(
      [
        { type: 'add', title: 'Buy milk', day: tomorrow, time: '18:00', priority: '', subtasks: [] },
        { type: 'reschedule', ref: 'm9', day: tomorrow, time: '' },
        { type: 'reschedule', ref: 'm1', day: '2020-01-01', time: '25:00' },
        { type: 'breakdown', ref: 'm1', subtasks: ['Find forms', ' ', 'File'] },
        { type: 'priority', ref: 'm1', priority: 'urgent' },
        { type: 'delete', ref: 'm1' },
      ],
      refs,
      today,
    );
    expect(out).toEqual([
      { type: 'add', title: 'Buy milk', day: tomorrow, time: '18:00', priority: undefined, subtasks: [] },
      { type: 'breakdown', ref: 'm1', subtasks: ['Find forms', 'File'] },
    ]);
  });

  it('applies actions through the reducer', () => {
    let s = st([m({ id: 'custom:t', title: 'Taxes' }), m({ id: 'cal:d', title: 'Dentist', startsAt: new Date(2026, 11, 14, 10).toISOString() })]);
    const dispatch = (a: Parameters<typeof reducer>[1]) => (s = reducer(s, a));
    const { refs } = chatContext(s, today);
    const taxes = [...refs].find(([, x]) => x.title === 'Taxes')![0];
    const dentist = [...refs].find(([, x]) => x.title === 'Dentist')![0];
    const notes = applyActions(
      [
        { type: 'breakdown', ref: taxes, subtasks: ['Gather W-2s', 'File online'] },
        { type: 'priority', ref: taxes, priority: 'high' },
        { type: 'reschedule', ref: dentist, day: tomorrow },
      ],
      refs,
      today,
      dispatch,
    );
    const t = s.missions.find((x) => x.id === 'custom:t')!;
    expect(t.subtasks?.map((x) => x.title)).toEqual(['Gather W-2s', 'File online']);
    expect(t.priority).toBe('high');
    expect(notes[2]).toMatch(/only your own to-dos can move days/);
    // Moving a to-do to another day keeps its checklist.
    const { refs: refs2 } = chatContext(s, today);
    const taxes2 = [...refs2].find(([, x]) => x.title === 'Taxes')![0];
    applyActions([{ type: 'reschedule', ref: taxes2, day: tomorrow, time: '09:00' }], refs2, today, dispatch);
    const moved = s.missions.filter((x) => x.id === 'custom:t');
    expect(moved).toHaveLength(1);
    expect(moved[0]).toMatchObject({ acceptedOn: tomorrow, dueTime: '09:00', priority: 'high' });
    expect(moved[0].subtasks).toHaveLength(2);
  });

  it('handles "add …" locally when the server is not set up', () => {
    const r = localReply('add gym tomorrow 6am', today);
    expect(r.ok && r.actions[0]).toMatchObject({ type: 'add', title: 'Gym', day: tomorrow, time: '06:00' });
    expect(localReply("what's next?", today).ok).toBe(false);
  });
});
