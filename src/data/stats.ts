import {
  computeHeat,
  daysBetween,
  healthScore,
  moneyScore,
  rankLevel,
  rankProgress,
  reputationScore,
  skillsScore,
  type StatResult,
} from '@/engine';
import type { StatKey } from '@/hud/palette';

import type { GameState } from './state';

export type Stats = Record<StatKey, StatResult> & { heat: number; rank: number; rankProgress: number };

const inLast = (date: string, today: string, days: number) => {
  const d = daysBetween(date, today);
  return d >= 0 && d < days;
};

export function computeStats(state: GameState, today: string): Stats {
  const heat = computeHeat(state.heatEvents, today);
  const practiceDays = new Set(state.practice.filter((p) => inLast(p.date, today, 30)).map((p) => p.date)).size;

  const recentMissions = state.missions.filter((m) => inLast(m.acceptedOn, today, 30));
  // Optional side jobs only ever help: a completed one counts, a skipped one doesn't.
  const decided = recentMissions.filter((m) => m.status === 'completed' || (m.status === 'failed' && !m.optional));
  const rep30 = state.reputation.filter((r) => inLast(r.date, today, 30));
  const crew = state.reputation.filter((r) => r.kind === 'crew_time' && inLast(r.date, today, 7));

  return {
    health: healthScore(state.healthDays, today),
    money: moneyScore(state.money),
    skills: state.skills.length ? skillsScore(state.skills, practiceDays) : { score: null, subs: [] },
    reputation: reputationScore({
      missionsAccepted30: decided.length || undefined,
      missionsCompletedOnTime30: decided.filter((m) => m.status === 'completed').length,
      crewHours7: crew.length ? crew.reduce((a, r) => a + (r.hours ?? 0), 0) : undefined,
      standingPoints30: rep30.some((r) => r.kind !== 'crew_time') ? rep30.filter((r) => r.kind !== 'crew_time').length : undefined,
      heat,
    }),
    heat,
    rank: rankLevel(state.totalXp),
    rankProgress: rankProgress(state.totalXp),
  };
}
