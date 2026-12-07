import { clamp01, combine, type SubScore } from './core';
import type { StatResult } from './health';

export type Skill = { id: string; name: string; xp: number };

export const SKILL_LEVEL_CAP = 50;
export const FULL_RATE_MINUTES_PER_DAY = 90;
export const TAPERED_XP_PER_MINUTE = 0.25;

export function skillLevel(xp: number): number {
  return Math.min(SKILL_LEVEL_CAP, Math.floor(Math.sqrt(Math.max(0, xp) / 50)));
}

/** XP to reach a level: inverse of skillLevel. */
export function xpForSkillLevel(level: number): number {
  return 50 * level * level;
}

/**
 * XP for a practice session: 1 XP per minute up to 90 minutes a day for that skill, 0.25 XP per minute after.
 * `minutesAlreadyToday` is practice already logged for the same skill today.
 */
export function practiceXp(minutes: number, minutesAlreadyToday = 0): number {
  const fullLeft = Math.max(0, FULL_RATE_MINUTES_PER_DAY - minutesAlreadyToday);
  const full = Math.min(minutes, fullLeft);
  return Math.round(full + (minutes - full) * TAPERED_XP_PER_MINUTE);
}

export const SKILLS_WEIGHTS = { mastery: 0.6, practice: 0.4 } as const;
export const TARGET_PRACTICE_DAYS = 20;

export function skillsScore(skills: Skill[], practiceDaysLast30: number): StatResult {
  const top = skills.map((s) => skillLevel(s.xp)).sort((a, b) => b - a).slice(0, 5);
  const mastery = top.length ? clamp01(top.reduce((a, b) => a + b, 0) / top.length / SKILL_LEVEL_CAP) : null;
  const subs: SubScore[] = [
    { key: 'mastery', weight: SKILLS_WEIGHTS.mastery, value: mastery },
    { key: 'practice', weight: SKILLS_WEIGHTS.practice, value: clamp01(practiceDaysLast30 / TARGET_PRACTICE_DAYS) },
  ];
  return { score: combine(subs), subs };
}
