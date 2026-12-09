/** Shared math for every stat. Pure functions, no platform imports, so the same code runs in the app and on the server. */

export type SubScore = { key: string; weight: number; value: number | null };

export const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export const average = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/**
 * Weighted 0-100 score. Sub-scores with no data (null) drop out and their weight is spread over the rest.
 * Returns null when no sub-score has data.
 */
export function combine(subs: SubScore[]): number | null {
  const available = subs.filter((s) => s.value !== null);
  const totalWeight = available.reduce((a, s) => a + s.weight, 0);
  if (!available.length || totalWeight === 0) return null;
  const sum = available.reduce((a, s) => a + s.weight * clamp01(s.value as number), 0);
  return Math.round((100 * sum) / totalWeight);
}

/** Mission XP a stat needs over 30 days to max its Missions sub-score: about three hustles a week. */
export const TARGET_MISSION_XP_30 = 450;

/** Missions sub-score: XP from finished missions for this stat in the last 30 days. Null until the first one. */
export function missionsSub(xp30: number | undefined, weight: number): SubScore {
  return { key: 'missions', weight, value: xp30 ? clamp01(xp30 / TARGET_MISSION_XP_30) : null };
}

export const DECAY_GRACE_DAYS = 14;
export const DECAY_RATE = 0.02;

/** After 14 days without new data, a sub-score drifts 2% a day toward neutral (0.5). */
export function decay(value: number, daysSinceData: number): number {
  const stale = daysSinceData - DECAY_GRACE_DAYS;
  if (stale <= 0) return value;
  const kept = Math.pow(1 - DECAY_RATE, stale);
  return 0.5 + (value - 0.5) * kept;
}

/** Whole days between two ISO dates (YYYY-MM-DD), b - a. */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
}

/** Rows whose date falls in the `days` days ending on `today` (inclusive). */
export function lastNDays<T extends { date: string }>(rows: T[], today: string, days: number): T[] {
  return rows.filter((r) => {
    const d = daysBetween(r.date, today);
    return d >= 0 && d < days;
  });
}

export function pluck<T, K extends keyof T>(rows: T[], key: K): number[] {
  return rows.map((r) => r[key]).filter((v): v is NonNullable<T[K]> & number => typeof v === 'number');
}
