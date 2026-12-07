import type { HealthDay, HeatEvent, HeatEventType, MoneySnapshot, Skill } from '@/engine';
import { practiceXp, xpMultiplier, computeHeat } from '@/engine';
import type { Mission, MissionTemplate } from '@/game/missions';

import { addDays } from './dates';

export type PracticeLog = { date: string; skillId: string; minutes: number; xp: number };
export type ReputationLog = { date: string; kind: 'crew_time' | 'endorsement' | 'work_win' | 'volunteering'; hours?: number };

/** Everything the player has logged. Local-first; synced to Supabase once signed in. */
export type GameState = {
  version: 1;
  healthDays: HealthDay[];
  money: MoneySnapshot;
  skills: Skill[];
  practice: PracticeLog[];
  reputation: ReputationLog[];
  heatEvents: HeatEvent[];
  missions: Mission[];
  totalXp: number;
  cashHidden: boolean;
};

export const INITIAL_STATE: GameState = {
  version: 1,
  healthDays: [],
  money: {},
  skills: [],
  practice: [],
  reputation: [],
  heatEvents: [],
  missions: [],
  totalXp: 0,
  cashHidden: true,
};

export type Action =
  | { type: 'hydrate'; state: GameState }
  | { type: 'logHealth'; date: string; data: Omit<HealthDay, 'date'> }
  | { type: 'setMoney'; data: MoneySnapshot; netWorth?: number; date: string }
  | { type: 'addSkill'; name: string }
  | { type: 'logPractice'; date: string; skillId: string; minutes: number }
  | { type: 'logReputation'; entry: ReputationLog }
  | { type: 'reportHeat'; date: string; event: HeatEventType }
  | { type: 'acceptMission'; date: string; mission: MissionTemplate }
  | { type: 'completeMission'; date: string; id: string }
  | { type: 'toggleCash' }
  | { type: 'reset' };

const missionKey = (m: { id: string; acceptedOn: string }) => `${m.id}@${m.acceptedOn}`;

export function reducer(state: GameState, action: Action): GameState {
  switch (action.type) {
    case 'hydrate':
      return { ...INITIAL_STATE, ...action.state };
    case 'logHealth': {
      const existing = state.healthDays.find((d) => d.date === action.date);
      const merged: HealthDay = { ...existing, ...action.data, date: action.date };
      return { ...state, healthDays: [...state.healthDays.filter((d) => d.date !== action.date), merged] };
    }
    case 'setMoney': {
      const series = state.money.netWorth ?? [];
      const netWorth =
        action.netWorth === undefined
          ? series
          : [...series.filter((p) => p.date !== action.date && p.date >= addDays(action.date, -90)), { date: action.date, value: action.netWorth }];
      return { ...state, money: { ...state.money, ...action.data, netWorth } };
    }
    case 'addSkill': {
      const name = action.name.trim();
      if (!name || state.skills.some((s) => s.name.toLowerCase() === name.toLowerCase())) return state;
      const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      return { ...state, skills: [...state.skills, { id, name, xp: 0 }] };
    }
    case 'logPractice': {
      if (action.minutes <= 0) return state;
      const already = state.practice
        .filter((p) => p.date === action.date && p.skillId === action.skillId)
        .reduce((a, p) => a + p.minutes, 0);
      const heat = computeHeat(state.heatEvents, action.date);
      const xp = Math.round(practiceXp(action.minutes, already) * xpMultiplier(heat));
      return {
        ...state,
        practice: [...state.practice, { date: action.date, skillId: action.skillId, minutes: action.minutes, xp }],
        skills: state.skills.map((s) => (s.id === action.skillId ? { ...s, xp: s.xp + xp } : s)),
        totalXp: state.totalXp + xp,
      };
    }
    case 'logReputation':
      return { ...state, reputation: [...state.reputation, action.entry] };
    case 'reportHeat':
      return { ...state, heatEvents: [...state.heatEvents, { date: action.date, type: action.event }] };
    case 'acceptMission': {
      const m: Mission = { ...action.mission, acceptedOn: action.date, dueOn: action.date, status: 'active' };
      if (state.missions.some((x) => missionKey(x) === missionKey(m))) return state;
      return { ...state, missions: [...state.missions, m] };
    }
    case 'completeMission': {
      const target = state.missions.find((m) => m.id === action.id && m.acceptedOn === action.date && m.status === 'active');
      if (!target) return state;
      const xp = Math.round(target.xp * xpMultiplier(computeHeat(state.heatEvents, action.date)));
      return {
        ...state,
        missions: state.missions.map((m) => (m === target ? { ...m, status: 'completed' } : m)),
        totalXp: state.totalXp + xp,
      };
    }
    case 'toggleCash':
      return { ...state, cashHidden: !state.cashHidden };
    case 'reset':
      return INITIAL_STATE;
  }
}

/** Active missions whose due day has passed become failed (they count against Reliability). */
export function expireMissions(state: GameState, today: string): GameState {
  if (!state.missions.some((m) => m.status === 'active' && m.dueOn < today)) return state;
  return { ...state, missions: state.missions.map((m) => (m.status === 'active' && m.dueOn < today ? { ...m, status: 'failed' } : m)) };
}
