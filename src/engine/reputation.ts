import { clamp01, combine, missionsSub, type SubScore } from './core';
import type { StatResult } from './health';
import { MAX_HEAT } from './heat';

export type ReputationInput = {
  /** XP from Reputation missions finished in the last 30 days. */
  missionXp30?: number;
  /** Hours with other people over the last 7 days (logged or from shared calendar events). */
  crewHours7?: number;
  /** Endorsements + work wins + volunteering sessions in the last 30 days. */
  standingPoints30?: number;
  heat: number;
};

export const REPUTATION_WEIGHTS = { missions: 0.4, crew: 0.25, standing: 0.2, heat: 0.15 } as const;
export const TARGET_CREW_HOURS_PER_WEEK = 5;
export const TARGET_STANDING_POINTS = 4;

export function reputationScore(r: ReputationInput): StatResult {
  const subs: SubScore[] = [
    missionsSub(r.missionXp30, REPUTATION_WEIGHTS.missions),
    {
      key: 'crew',
      weight: REPUTATION_WEIGHTS.crew,
      value: r.crewHours7 === undefined ? null : clamp01(r.crewHours7 / TARGET_CREW_HOURS_PER_WEEK),
    },
    {
      key: 'standing',
      weight: REPUTATION_WEIGHTS.standing,
      value: r.standingPoints30 === undefined ? null : clamp01(r.standingPoints30 / TARGET_STANDING_POINTS),
    },
    { key: 'heat', weight: REPUTATION_WEIGHTS.heat, value: 1 - r.heat / MAX_HEAT },
  ];
  // Heat alone says nothing about standing: wait for at least one real reputation input.
  const hasInput = subs.some((s) => s.key !== 'heat' && s.value !== null);
  return { score: hasInput ? combine(subs) : null, subs };
}
