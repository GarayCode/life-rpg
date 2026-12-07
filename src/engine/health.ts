import { average, clamp01, combine, daysBetween, decay, lastNDays, pluck, type SubScore } from './core';

/** One day of health data, from HealthKit / Health Connect or manual logs. Missing fields mean "no data". */
export type HealthDay = {
  date: string; // YYYY-MM-DD
  steps?: number;
  activeMinutes?: number;
  sleepHours?: number;
  /** Bedtime as minutes after 18:00 (so 23:30 = 330, 00:30 = 390). */
  bedtimeMinutes?: number;
  restingHr?: number;
  weightKg?: number;
  waterMl?: number;
  alcoholDrinks?: number;
};

export type HealthGoals = {
  stepsPerDay: number;
  activeMinutesPerWeek: number;
  sleepMin: number;
  sleepMax: number;
  waterMlPerDay: number;
  maxDrinksPerWeek: number;
  weight?: { startKg: number; goalKg: number };
};

export const DEFAULT_HEALTH_GOALS: HealthGoals = {
  stepsPerDay: 8000,
  activeMinutesPerWeek: 150,
  sleepMin: 7,
  sleepMax: 9,
  waterMlPerDay: 2000,
  maxDrinksPerWeek: 14,
};

export const HEALTH_WEIGHTS = { activity: 0.3, sleep: 0.25, cardio: 0.15, body: 0.15, fuel: 0.15 } as const;

function activity(week: HealthDay[], g: HealthGoals): number | null {
  const steps = average(pluck(week, 'steps'));
  const minutes = pluck(week, 'activeMinutes');
  const parts: number[] = [];
  if (steps !== null) parts.push(clamp01(steps / g.stepsPerDay));
  if (minutes.length) parts.push(clamp01(minutes.reduce((a, b) => a + b, 0) / g.activeMinutesPerWeek));
  return average(parts);
}

function sleep(week: HealthDay[], g: HealthGoals): number | null {
  const hours = average(pluck(week, 'sleepHours'));
  if (hours === null) return null;
  const off = hours < g.sleepMin ? g.sleepMin - hours : hours > g.sleepMax ? hours - g.sleepMax : 0;
  let s = 1 - 0.15 * off;
  const bedtimes = pluck(week, 'bedtimeMinutes');
  if (bedtimes.length >= 2 && Math.max(...bedtimes) - Math.min(...bedtimes) > 90) s -= 0.1;
  return clamp01(s);
}

/** Recent resting HR vs own 90-day baseline: 5 bpm below baseline = 1.0, equal = 0.5. */
function cardio(week: HealthDay[], quarter: HealthDay[]): number | null {
  const recent = average(pluck(week, 'restingHr'));
  const baseline = average(pluck(quarter, 'restingHr'));
  if (recent === null || baseline === null) return null;
  return clamp01(0.5 + (baseline - recent) / 10);
}

function body(week: HealthDay[], g: HealthGoals): number | null {
  if (!g.weight) return null;
  const current = average(pluck(week, 'weightKg'));
  if (current === null) return null;
  const { startKg, goalKg } = g.weight;
  if (startKg === goalKg) return 1;
  return clamp01((startKg - current) / (startKg - goalKg));
}

function fuel(week: HealthDay[], g: HealthGoals): number | null {
  const parts: number[] = [];
  const water = average(pluck(week, 'waterMl'));
  if (water !== null) parts.push(clamp01(water / g.waterMlPerDay));
  const drinks = pluck(week, 'alcoholDrinks');
  if (drinks.length) parts.push(clamp01(1 - drinks.reduce((a, b) => a + b, 0) / g.maxDrinksPerWeek));
  return average(parts);
}

export type StatResult = { score: number | null; subs: SubScore[] };

export function healthScore(days: HealthDay[], today: string, goals: HealthGoals = DEFAULT_HEALTH_GOALS): StatResult {
  const week = lastNDays(days, today, 7);
  const quarter = lastNDays(days, today, 90);
  const lastDate = days.map((d) => d.date).filter((d) => daysBetween(d, today) >= 0).sort().at(-1);
  const stale = lastDate ? daysBetween(lastDate, today) : 0;
  // When the week is empty, fall back to the last 30 days so decay has something to work from.
  const span = week.length ? week : lastNDays(days, today, 30);
  const withDecay = (v: number | null) => (v === null ? null : decay(v, stale));
  const subs: SubScore[] = [
    { key: 'activity', weight: HEALTH_WEIGHTS.activity, value: withDecay(activity(span, goals)) },
    { key: 'sleep', weight: HEALTH_WEIGHTS.sleep, value: withDecay(sleep(span, goals)) },
    { key: 'cardio', weight: HEALTH_WEIGHTS.cardio, value: withDecay(cardio(span, quarter)) },
    { key: 'body', weight: HEALTH_WEIGHTS.body, value: withDecay(body(span, goals)) },
    { key: 'fuel', weight: HEALTH_WEIGHTS.fuel, value: withDecay(fuel(span, goals)) },
  ];
  return { score: combine(subs), subs };
}
