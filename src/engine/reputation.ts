import { clamp01, combine, type SubScore } from './core';
import type { StatResult } from './health';
import { MAX_HEAT } from './heat';

export type ReputationInput = {
  missionsAccepted30?: number;
  missionsCompletedOnTime30?: number;
  /** Hours with other people over the last 7 days (logged or from shared calendar events). */
  crewHours7?: number;
  /** Endorsements + work wins + volunteering sessions in the last 30 days. */
  standingPoints30?: number;
  heat: number;
};

export const REPUTATION_WEIGHTS = { reliability: 0.4, crew: 0.25, standing: 0.2, heat: 0.15 } as const;
export const TARGET_CREW_HOURS_PER_WEEK = 5;
export const TARGET_STANDING_POINTS = 4;

export function reputationScore(r: ReputationInput): StatResult {
  const subs: SubScore[] = [
    {
      key: 'reliability',
      weight: REPUTATION_WEIGHTS.reliability,
      value: r.missionsAccepted30 ? clamp01((r.missionsCompletedOnTime30 ?? 0) / r.missionsAccepted30) : null,
    },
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
