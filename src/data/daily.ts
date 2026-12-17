import { computeHeat, xpMultiplier } from '@/engine';
import type { Mission } from '@/game/missions';
import { STORY_CHAPTER_XP, STORY_COMPLETE_BONUS_XP } from '@/game/missions';
import type { StatKey } from '@/hud/palette';

import type { GameState } from './state';

/** XP per stat that fills a daily bar: about two normal missions. */
export const DAILY_GOAL_XP = 60;

export type DailyStat = { xp: number; goal: number; missions: { title: string; xp: number }[] };
export type DailyStats = Record<StatKey, DailyStat> & { storyBonus: number };

const STAT_KEYS: StatKey[] = ['health', 'money', 'skills', 'reputation'];

/**
 * XP earned on `today` (local date) per stat, from missions, side jobs and calendar events, after Heat.
 * My Story chapters are kept apart as a bonus so they don't swamp the daily bars.
 */
export function computeDaily(state: GameState, today: string): DailyStats {
  const mult = xpMultiplier(computeHeat(state.heatEvents, today));
  const earned = (m: Mission) => m.earnedXp ?? Math.round(m.xp * mult);
  const out = Object.fromEntries(STAT_KEYS.map((k) => [k, { xp: 0, goal: DAILY_GOAL_XP, missions: [] }])) as unknown as DailyStats;
  for (const m of state.missions) {
    if (m.status !== 'completed' || m.acceptedOn !== today) continue;
    const xp = earned(m);
    out[m.stat].xp += xp;
    out[m.stat].missions.push({ title: m.title, xp });
  }
  let storyBonus = 0;
  for (const s of state.stories) {
    for (const c of s.chapters) if (c.doneOn === today) storyBonus += STORY_CHAPTER_XP;
    if (s.completedOn === today) storyBonus += STORY_COMPLETE_BONUS_XP;
  }
  out.storyBonus = Math.round(storyBonus * mult);
  return out;
}
