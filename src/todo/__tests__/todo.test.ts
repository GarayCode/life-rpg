import { describe, expect, it } from 'vitest';

import { INITIAL_STATE, reducer, rollover, type GameState } from '@/data/state';

import { parseQuickAdd } from '../quick-add';
import { isScheduled, routineMissionId, routineStreak } from '../recurrence';
import { planReminders } from '../reminder-plan';

// 2026-12-14 is a Monday.
const MON = '2026-12-14';
const TUE = '2026-12-15';

describe('quick add', () => {
  it('reads day, time, priority and stat', () => {
    expect(parseQuickAdd('gym tomorrow 6am !high', MON)).toMatchObject({
      title: 'Gym', on: TUE, dueTime: '06:00', priority: 'high', stat: 'health', remindBefore: 15,
    });
  });
  it('handles weekdays, 24h times and tags', () => {
    expect(parseQuickAdd('pay rent friday at 18:30 #money p2', MON)).toMatchObject({ title: 'Pay rent', on: '2026-12-18', dueTime: '18:30', priority: 'med', stat: 'money' });
    expect(parseQuickAdd('call mom next monday', MON)).toMatchObject({ title: 'Call mom', on: '2026-12-21', stat: 'reputation' });
    expect(parseQuickAdd('study in 3 days', MON)?.on).toBe('2026-12-17');
    expect(parseQuickAdd('dentist 1/5 at 9:15am', MON)).toMatchObject({ on: '2027-01-05', dueTime: '09:15' });
  });
  it('reads repeats', () => {
    expect(parseQuickAdd('walk every day 7am', MON)?.recurrence).toEqual({ kind: 'daily' });
    expect(parseQuickAdd('standup every weekday', MON)?.recurrence).toEqual({ kind: 'weekdays' });
    const lift = parseQuickAdd('lift every tue and thu 6pm', MON)!;
    expect(lift.recurrence).toEqual({ kind: 'weekly', days: [2, 4] });
    expect(lift.on).toBe(TUE);
    expect(lift.title).toBe('Lift');
    expect(parseQuickAdd('water plants every 3 days', MON)?.recurrence).toEqual({ kind: 'interval', every: 3 });
  });
  it('splits a checklist and custom reminder', () => {
    expect(parseQuickAdd('groceries tonight remind 1h: milk, eggs and bread', MON)).toMatchObject({
      title: 'Groceries', on: MON, dueTime: '20:00', remindBefore: 60, subtasks: ['milk', 'eggs', 'bread'], stat: 'money',
    });
  });
  it('returns null for empty text', () => {
    expect(parseQuickAdd('  tomorrow ', MON)).toBeNull();
  });
});

const todo = (s: GameState, on: string, title: string, extra = {}) =>
  reducer(s, { type: 'addTodo', date: MON, on, mission: { id: `custom:${title}`, stat: 'skills', tier: 'hustle', title, xp: 40, ...extra } });

describe('to-dos', () => {
  it('carry over unfinished, fail when auto-carry is off', () => {
    let s = todo(INITIAL_STATE, MON, 'Read', { focus: true });
    s = rollover(s, TUE);
    expect(s.missions[0]).toMatchObject({ acceptedOn: TUE, status: 'active', carried: 1 });
    expect(s.missions[0].focus).toBeUndefined();
    s = reducer(s, { type: 'setAutoCarry', on: false });
    s = rollover(s, '2026-12-16');
    expect(s.missions[0].status).toBe('failed');
  });
  it('caps focus at three', () => {
    let s = INITIAL_STATE;
    for (const t of ['a', 'b', 'c', 'd']) s = todo(s, MON, t);
    for (const t of ['a', 'b', 'c', 'd']) s = reducer(s, { type: 'toggleFocus', date: MON, id: `custom:${t}` });
    expect(s.missions.filter((m) => m.focus)).toHaveLength(3);
    s = reducer(s, { type: 'toggleFocus', date: MON, id: 'custom:a' });
    expect(s.missions.filter((m) => m.focus)).toHaveLength(2);
  });
  it('manages subtasks and priority', () => {
    let s = todo(INITIAL_STATE, MON, 'Move');
    s = reducer(s, { type: 'addSubtask', date: MON, id: 'custom:Move', title: 'Boxes' });
    s = reducer(s, { type: 'addSubtask', date: MON, id: 'custom:Move', title: 'Van' });
    s = reducer(s, { type: 'toggleSubtask', date: MON, id: 'custom:Move', subtaskId: '1' });
    s = reducer(s, { type: 'removeSubtask', date: MON, id: 'custom:Move', subtaskId: '2' });
    s = reducer(s, { type: 'updateMission', date: MON, id: 'custom:Move', patch: { priority: 'high', dueTime: undefined } });
    expect(s.missions[0].subtasks).toEqual([{ id: '1', title: 'Boxes', done: true }]);
    expect(s.missions[0].priority).toBe('high');
    expect('dueTime' in s.missions[0]).toBe(false);
  });
});

describe('routines', () => {
  const add = () =>
    reducer(INITIAL_STATE, { type: 'addRoutine', date: MON, routine: { title: 'Walk', stat: 'health', xp: 40, rule: { kind: 'weekdays' }, startsOn: MON } });
  it('schedule by rule', () => {
    expect(isScheduled({ kind: 'weekdays' }, MON, '2026-12-19')).toBe(false);
    expect(isScheduled({ kind: 'weekly', days: [1] }, MON, '2026-12-21')).toBe(true);
    expect(isScheduled({ kind: 'interval', every: 2 }, MON, '2026-12-16')).toBe(true);
    expect(isScheduled({ kind: 'interval', every: 2 }, MON, '2026-12-17')).toBe(false);
  });
  it('spawn daily, build a streak with bonus XP, and lapse when missed', () => {
    let s = add();
    const id = routineMissionId(s.routines[0].id);
    expect(s.missions).toHaveLength(1);
    s = reducer(s, { type: 'completeMission', date: MON, id });
    expect(s.totalXp).toBe(40);
    s = rollover(s, TUE);
    s = reducer(s, { type: 'completeMission', date: TUE, id });
    expect(s.totalXp).toBe(40 + 45);
    expect(routineStreak(s.routines[0], s.missions, TUE).current).toBe(2);
    s = rollover(s, '2026-12-16');
    s = rollover(s, '2026-12-17');
    expect(s.missions.find((m) => m.acceptedOn === '2026-12-16')?.status).toBe('lapsed');
    const streak = routineStreak(s.routines[0], s.missions, '2026-12-17');
    expect(streak).toEqual({ current: 0, best: 2 });
  });
  it('removing a routine drops only today’s unfinished copy', () => {
    let s = add();
    s = reducer(s, { type: 'removeRoutine', date: MON, id: s.routines[0].id });
    expect(s.routines).toHaveLength(0);
    expect(s.missions).toHaveLength(0);
  });
});

describe('reminders', () => {
  it('plan future reminders only', () => {
    let s = todo(INITIAL_STATE, MON, 'Gym', { dueTime: '18:00', remindBefore: 30 });
    s = todo(s, MON, 'Early', { dueTime: '06:00', remindBefore: 0 });
    s = todo(s, MON, 'Quiet', { dueTime: '19:00' });
    const plan = planReminders(s.missions, MON, new Date(2026, 11, 14, 12, 0));
    expect(plan).toHaveLength(1);
    expect(plan[0].at).toEqual(new Date(2026, 11, 14, 17, 30));
    expect(plan[0].body).toContain('30 min');
  });
});

describe('quick add checklist', () => {
  it('splits after a priority tag with a colon', () => {
    expect(parseQuickAdd('pay rent tonight p1: check balance, transfer', MON)).toMatchObject({ title: 'Pay rent', priority: 'high', subtasks: ['check balance', 'transfer'] });
  });
});

describe('start', () => {
  it('accepts if needed and marks started once', () => {
    const m = { id: 'custom:x', stat: 'health' as const, tier: 'hustle' as const, title: 'X', xp: 40 };
    let s = reducer(INITIAL_STATE, { type: 'startMission', date: MON, mission: m });
    expect(s.missions[0]).toMatchObject({ status: 'active', started: true, acceptedOn: MON });
    s = todo(INITIAL_STATE, MON, 'Y');
    expect(s.missions[0].started).toBeUndefined();
    s = reducer(s, { type: 'startMission', date: MON, mission: s.missions[0] });
    expect(s.missions).toHaveLength(1);
    expect(s.missions[0].started).toBe(true);
  });
});

describe('spoken quick add', () => {
  it('reads dictation phrasing', () => {
    expect(parseQuickAdd('Gym tomorrow at 6 a.m. high priority', MON)).toMatchObject({ title: 'Gym', on: TUE, dueTime: '06:00', priority: 'high' });
    expect(parseQuickAdd("call mom friday at six o'clock remind me 30 minutes before", MON)).toMatchObject({ title: 'Call mom', on: '2026-12-18', dueTime: '18:00', remindBefore: 30 });
    expect(parseQuickAdd('standup every week day at half past 9 a.m.', MON)).toMatchObject({ title: 'Standup', recurrence: { kind: 'weekdays' }, dueTime: '09:30' });
    expect(parseQuickAdd('pay bills the day after tomorrow it is important', MON)).toMatchObject({ on: '2026-12-16', priority: 'high' });
    expect(parseQuickAdd('groceries tonight with a list of milk, eggs and bread', MON)).toMatchObject({ title: 'Groceries', subtasks: ['milk', 'eggs', 'bread'] });
    expect(parseQuickAdd('water plants every other day low priority remind me an hour before at 7 30 pm', MON)).toMatchObject({
      recurrence: { kind: 'interval', every: 2 }, priority: 'low', remindBefore: 60, dueTime: '19:30',
    });
  });
});

describe('side jobs', () => {
  it('stay started across days even with auto-carry off', () => {
    let s = reducer(INITIAL_STATE, { type: 'setAutoCarry', on: false });
    s = reducer(s, { type: 'startMission', date: MON, mission: { id: 'side:a', stat: 'skills', tier: 'hustle', title: 'Read', xp: 30 }, optional: true });
    s = rollover(s, TUE);
    expect(s.missions[0]).toMatchObject({ acceptedOn: TUE, status: 'active', started: true });
  });
});
