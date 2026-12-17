import {
  combine,
  computeHeat,
  daysBetween,
  healthScore,
  missionsSub,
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

/** Missions weigh a sixth of a stat once all its logged inputs have data, and the whole stat when none do yet. */
const MISSIONS_WEIGHT = 0.2;

function withMissions(r: StatResult, xp30: number): StatResult {
  const subs = [...r.subs, missionsSub(xp30, MISSIONS_WEIGHT)];
  return { score: combine(subs), subs };
}

export function computeStats(state: GameState, today: string): Stats {
  const heat = computeHeat(state.heatEvents, today);
  const practiceDays = new Set(state.practice.filter((p) => inLast(p.date, today, 30)).map((p) => p.date)).size;

  // Finished missions feed their stat's score, so the bar moves when you do them.
  const missionXp30: Record<StatKey, number> = { health: 0, money: 0, skills: 0, reputation: 0 };
  for (const m of state.missions) {
    if (m.status === 'completed' && inLast(m.acceptedOn, today, 30)) missionXp30[m.stat] += m.xp;
  }
  const rep30 = state.reputation.filter((r) => inLast(r.date, today, 30));
  const crew = state.reputation.filter((r) => r.kind === 'crew_time' && inLast(r.date, today, 7));

  return {
    health: withMissions(healthScore(state.healthDays, today), missionXp30.health),
    money: withMissions(moneyScore(state.money), missionXp30.money),
    skills: withMissions(state.skills.length ? skillsScore(state.skills, practiceDays) : { score: null, subs: [] }, missionXp30.skills),
    reputation: reputationScore({
      missionXp30: missionXp30.reputation || undefined,
      crewHours7: crew.length ? crew.reduce((a, r) => a + (r.hours ?? 0), 0) : undefined,
      standingPoints30: rep30.some((r) => r.kind !== 'crew_time') ? rep30.filter((r) => r.kind !== 'crew_time').length : undefined,
      heat,
    }),
    heat,
    rank: rankLevel(state.totalXp),
    rankProgress: rankProgress(state.totalXp),
  };
}
