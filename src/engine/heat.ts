import { daysBetween } from './core';

/** Things that raise Heat, and how many stars each adds. */
export const HEAT_EVENTS = {
  missedBill: 2,
  overdraft: 2,
  budgetBlowout: 1,
  brokenCommitment: 1,
  shortSleepStreak: 1,
} as const;

export type HeatEventType = keyof typeof HEAT_EVENTS;
export type HeatEvent = { date: string; type: HeatEventType };

export const MAX_HEAT = 5;
export const CLEAN_DAYS_PER_STAR = 3;
export const XP_PENALTY_PER_STAR = 0.1;

/** Heat (0-5 stars) on `today`: events add stars, every 3 clean days in a row remove one. */
export function computeHeat(events: HeatEvent[], today: string): number {
  const sorted = events.filter((e) => daysBetween(e.date, today) >= 0).sort((a, b) => a.date.localeCompare(b.date));
  let heat = 0;
  let cursor: string | null = null;
  for (const e of sorted) {
    if (cursor !== null) heat = cool(heat, daysBetween(cursor, e.date) - 1);
    heat = Math.min(MAX_HEAT, heat + HEAT_EVENTS[e.type]);
    cursor = e.date;
  }
  if (cursor !== null) heat = cool(heat, daysBetween(cursor, today));
  return heat;
}

function cool(heat: number, cleanDays: number): number {
  if (cleanDays <= 0) return heat;
  return Math.max(0, heat - Math.floor(cleanDays / CLEAN_DAYS_PER_STAR));
}

export function xpMultiplier(heat: number): number {
  return Math.max(0, 1 - XP_PENALTY_PER_STAR * heat);
}
