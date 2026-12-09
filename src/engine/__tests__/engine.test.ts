import { describe, expect, it } from 'vitest';

import {
  combine,
  computeHeat,
  decay,
  healthScore,
  moneyScore,
  practiceXp,
  rankLevel,
  rankProgress,
  reputationScore,
  skillLevel,
  skillsScore,
  weeklyStatBonus,
  xpMultiplier,
  type HealthDay,
} from '..';

const TODAY = '2026-12-07';
const day = (offset: number, data: Omit<HealthDay, 'date'>): HealthDay => ({
  date: new Date(Date.parse(TODAY) - offset * 86_400_000).toISOString().slice(0, 10),
  ...data,
});

describe('combine', () => {
  it('spreads weight from missing sub-scores over the rest', () => {
    expect(combine([{ key: 'a', weight: 0.3, value: 1 }, { key: 'b', weight: 0.7, value: null }])).toBe(100);
    expect(combine([{ key: 'a', weight: 0.5, value: 1 }, { key: 'b', weight: 0.5, value: 0 }])).toBe(50);
  });
  it('returns null with no data', () => {
    expect(combine([{ key: 'a', weight: 1, value: null }])).toBeNull();
  });
  it('clamps sub-scores to 0..1', () => {
    expect(combine([{ key: 'a', weight: 1, value: 3 }])).toBe(100);
  });
});

describe('decay', () => {
  it('leaves fresh data alone and drifts stale data toward 0.5', () => {
    expect(decay(1, 14)).toBe(1);
    expect(decay(1, 15)).toBeCloseTo(0.99);
    expect(decay(0, 400)).toBeGreaterThan(0.49);
  });
});

describe('healthScore', () => {
  it('scores a perfect week at 100', () => {
    const days = Array.from({ length: 7 }, (_, i) =>
      day(i, { steps: 10000, activeMinutes: 30, sleepHours: 8, bedtimeMinutes: 300, waterMl: 2500, alcoholDrinks: 0 }),
    );
    expect(healthScore(days, TODAY).score).toBe(100);
  });
  it('penalises short sleep and irregular bedtimes', () => {
    const days = [day(0, { sleepHours: 5, bedtimeMinutes: 240 }), day(1, { sleepHours: 5, bedtimeMinutes: 400 })];
    const sleep = healthScore(days, TODAY).subs.find((s) => s.key === 'sleep');
    expect(sleep?.value).toBeCloseTo(1 - 0.3 - 0.1);
  });
  it('rewards resting heart rate below baseline', () => {
    const days = [
      ...Array.from({ length: 7 }, (_, i) => day(i, { restingHr: 60 })),
      ...Array.from({ length: 30 }, (_, i) => day(30 + i, { restingHr: 70 })),
    ];
    expect(healthScore(days, TODAY).subs.find((s) => s.key === 'cardio')?.value).toBeGreaterThan(0.8);
  });
  it('scores body progress only with a weight goal', () => {
    const days = [day(0, { weightKg: 85 })];
    expect(healthScore(days, TODAY).subs.find((s) => s.key === 'body')?.value).toBeNull();
    const goals = { stepsPerDay: 8000, activeMinutesPerWeek: 150, sleepMin: 7, sleepMax: 9, waterMlPerDay: 2000, maxDrinksPerWeek: 14, weight: { startKg: 90, goalKg: 80 } };
    expect(healthScore(days, TODAY, goals).subs.find((s) => s.key === 'body')?.value).toBeCloseTo(0.5);
  });
  it('returns null with no data at all', () => {
    expect(healthScore([], TODAY).score).toBeNull();
  });
  it('decays when nothing was logged for weeks', () => {
    const days = [day(24, { steps: 16000 })];
    const activity = healthScore(days, TODAY).subs.find((s) => s.key === 'activity')?.value ?? 0;
    expect(activity).toBeLessThan(1);
    expect(activity).toBeGreaterThan(0.5);
  });
});

describe('moneyScore', () => {
  it('hits 100 at every target', () => {
    const r = moneyScore({
      income30: 5000,
      spending30: 4000,
      liquidCash: 24000,
      avgMonthlySpending: 4000,
      monthlyDebtPayments: 0,
      budgetsKept: 5,
      budgetsTotal: 5,
      netWorth: [{ date: '2026-09-08', value: 50000 }, { date: TODAY, value: 55000 }],
    });
    expect(r.score).toBe(100);
  });
  it('penalises high debt and credit utilisation', () => {
    const r = moneyScore({ income30: 5000, monthlyDebtPayments: 900, creditUtilization: 0.6 });
    expect(r.subs.find((s) => s.key === 'debt')?.value).toBeCloseTo(1 - 0.5 - 0.3);
  });
  it('treats flat net worth as neutral', () => {
    const r = moneyScore({ netWorth: [{ date: '2026-09-08', value: 1000 }, { date: TODAY, value: 1000 }] });
    expect(r.score).toBe(50);
  });
});

describe('skills', () => {
  it('levels on sqrt curve with a cap', () => {
    expect(skillLevel(0)).toBe(0);
    expect(skillLevel(50)).toBe(1);
    expect(skillLevel(200)).toBe(2);
    expect(skillLevel(10_000_000)).toBe(50);
  });
  it('tapers XP after 90 minutes a day', () => {
    expect(practiceXp(60)).toBe(60);
    expect(practiceXp(120)).toBe(90 + 8);
    expect(practiceXp(30, 90)).toBe(8);
  });
  it('mixes mastery and practice', () => {
    const r = skillsScore([{ id: 'a', name: 'Coding', xp: 50 * 25 * 25 }], 20);
    expect(r.score).toBe(Math.round(100 * (0.6 * 0.5 + 0.4)));
  });
});

describe('heat', () => {
  it('stacks events and caps at 5', () => {
    expect(computeHeat([{ date: TODAY, type: 'missedBill' }, { date: TODAY, type: 'overdraft' }, { date: TODAY, type: 'overdraft' }], TODAY)).toBe(5);
  });
  it('cools one star per 3 clean days', () => {
    expect(computeHeat([{ date: '2026-12-01', type: 'missedBill' }], TODAY)).toBe(0);
    expect(computeHeat([{ date: '2026-12-04', type: 'missedBill' }], TODAY)).toBe(1);
  });
  it('ignores future events', () => {
    expect(computeHeat([{ date: '2026-12-20', type: 'missedBill' }], TODAY)).toBe(0);
  });
  it('cuts XP 10% per star', () => {
    expect(xpMultiplier(3)).toBeCloseTo(0.7);
  });
});

describe('reputationScore', () => {
  it('needs at least one input besides heat', () => {
    expect(reputationScore({ heat: 0 }).score).toBeNull();
    expect(reputationScore({ crewHours7: 5, heat: 0 }).score).toBe(100);
    expect(reputationScore({ crewHours7: 5, heat: 5 }).score).toBe(Math.round((100 * 0.25) / 0.4));
  });
  it('weights missions most', () => {
    const r = reputationScore({ missionXp30: 225, crewHours7: 5, standingPoints30: 4, heat: 0 });
    expect(r.score).toBe(80);
  });
  it('one small mission is nowhere near 100', () => {
    expect(reputationScore({ missionXp30: 30, heat: 0 }).score).toBeLessThan(40);
  });
});

describe('rank', () => {
  it('starts at 1 and grows on a sqrt curve', () => {
    expect(rankLevel(0)).toBe(1);
    expect(rankLevel(100)).toBe(2);
    expect(rankLevel(400)).toBe(3);
    expect(rankProgress(250)).toBeCloseTo(0.5);
  });
  it('awards 10 XP per stat point gained, ignoring losses', () => {
    expect(weeklyStatBonus({ health: 50, money: 60, skills: null }, { health: 55, money: 40, skills: 30 })).toBe(50);
  });
});
