import { describe, expect, it } from 'vitest';

import { INITIAL_STATE, reducer, type GameState } from '@/data/state';

import {
  budgetStatus,
  buildReview,
  goalPace,
  goalProgress,
  habitHitRate,
  habitMet,
  habitStreak,
  milestoneChapters,
  milestonesReached,
  moneyFeed,
  periodRange,
  type Goal,
  type Habit,
  awardActions,
} from '../model';

// 2026-12-14 is a Monday.
const MON = '2026-12-14';

const goal = (over: Partial<Goal> = {}): Goal => ({
  id: 'g1', title: 'Lose 10 lb', stat: 'health', unit: 'lb', start: 185, target: 175, createdOn: '2026-12-01', checkIns: [], ...over,
});

const habit = (over: Partial<Habit> = {}): Habit => ({
  id: 'h1', title: 'Sleep', metric: 'sleep', stat: 'health', target: 7, dir: 'atLeast', xp: 20, createdOn: '2026-12-01', log: {}, ...over,
});

describe('goals', () => {
  it('measures progress both ways', () => {
    expect(goalProgress(goal({ checkIns: [{ date: MON, value: 180 }] }))).toBe(0.5);
    expect(goalProgress(goal({ start: 0, target: 2000, checkIns: [{ date: MON, value: 500 }] }))).toBe(0.25);
    expect(goalProgress(goal({ checkIns: [{ date: MON, value: 190 }] }))).toBe(0);
    expect(goalProgress(goal({ checkIns: [{ date: MON, value: 170 }] }))).toBe(1);
  });
  it('makes one chapter per milestone and counts reached ones', () => {
    expect(milestoneChapters(goal())).toEqual(['25% there: 182.5 lb', '50% there: 180 lb', '75% there: 177.5 lb', 'Hit the target: 175 lb']);
    expect(milestonesReached(goal(), 180)).toBe(2);
    expect(milestonesReached(goal(), 175)).toBe(4);
  });
  it('tells pace against the deadline', () => {
    const g = goal({ createdOn: '2026-12-01', deadline: '2026-12-31', checkIns: [{ date: MON, value: 184 }] });
    expect(goalPace(g, MON).status).toBe('behind');
    expect(goalPace({ ...g, checkIns: [{ date: MON, value: 178 }] }, MON).status).toBe('ahead');
    expect(goalPace(goal(), MON).status).toBe('none');
  });
});

describe('habits', () => {
  it('checks targets both ways', () => {
    expect(habitMet({ dir: 'atLeast', target: 7 }, 7.5)).toBe(true);
    expect(habitMet({ dir: 'atMost', target: 1 }, 2)).toBe(false);
    expect(habitMet({ dir: 'atMost', target: 1 }, undefined)).toBe(false);
  });
  it('counts streaks and hit rate', () => {
    const h = habit({ log: { '2026-12-10': 8, '2026-12-11': 5, '2026-12-12': 7, '2026-12-13': 7.5 } });
    expect(habitStreak(h, MON)).toEqual({ current: 2, best: 2 });
    expect(habitStreak({ ...h, log: { ...h.log, [MON]: 9 } }, MON).current).toBe(3);
    expect(habitHitRate(h, MON, 7)).toEqual({ hit: 3, of: 7 });
  });
});

describe('finance', () => {
  const expenses = [
    { id: 'a', date: '2026-12-02', amount: 300, category: 'Food' },
    { id: 'b', date: '2026-12-10', amount: 150, category: 'food' },
    { id: 'c', date: '2026-11-20', amount: 80, category: 'Fun' },
  ];
  const budgets = [
    { id: 'x', category: 'Food', monthly: 400 },
    { id: 'y', category: 'Fun', monthly: 100 },
  ];
  it('tracks budgets this month', () => {
    const s = budgetStatus(budgets, expenses, MON);
    expect(s.map((b) => [b.spent, b.kept])).toEqual([[450, false], [0, true]]);
  });
  it('feeds the Money stat only with what it knows', () => {
    expect(moneyFeed({ budgets, expenses }, MON)).toEqual({ spending30: 530, budgetsTotal: 2, budgetsKept: 1 });
    expect(moneyFeed({ budgets: [], expenses: [] }, MON)).toEqual({});
  });
});

describe('reviews', () => {
  it('finds week and month ranges', () => {
    expect(periodRange('week', '2026-12-16')).toMatchObject({ from: MON, to: '2026-12-20' });
    expect(periodRange('week', '2026-12-16', 1)).toMatchObject({ from: '2026-12-07', to: '2026-12-13' });
    expect(periodRange('month', MON)).toMatchObject({ from: '2026-12-01', to: '2026-12-31', label: 'December' });
    expect(periodRange('month', '2027-01-05', 1)).toMatchObject({ from: '2026-12-01', to: '2026-12-31' });
  });
  it('compares XP per stat with the period before', () => {
    const done = (id: string, date: string, xp: number) => ({ id, stat: 'health' as const, tier: 'hustle' as const, title: id, xp, acceptedOn: date, dueOn: date, status: 'completed' as const, earnedXp: xp });
    const game: GameState = { ...INITIAL_STATE, missions: [done('a', MON, 40), done('b', '2026-12-15', 20), done('c', '2026-12-08', 30)] };
    const r = buildReview('week', '2026-12-15', game, { goals: [], habits: [], expenses: [] });
    const health = r.stats.find((s) => s.stat === 'health')!;
    expect(health).toMatchObject({ xp: 60, prev: 30, change: 1 });
    expect(health.daily.slice(0, 3)).toEqual([40, 20, 0]);
    expect(r.missions.done).toBe(2);
  });
});

describe('XP awards', () => {
  it('pays once per day through the normal mission flow', () => {
    const m = { id: 'habit:h1', stat: 'health' as const, tier: 'hustle' as const, title: 'Habit: Sleep', xp: 20 };
    const s1 = awardActions(INITIAL_STATE, MON, m).reduce(reducer, INITIAL_STATE);
    expect(s1.totalXp).toBe(20);
    expect(s1.statXp.health).toBe(20);
    expect(awardActions(s1, MON, m)).toEqual([]);
  });
});
