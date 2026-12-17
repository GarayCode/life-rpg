import type { HealthDay, HeatEvent, HeatEventType, MoneySnapshot, Skill } from '@/engine';
import { practiceXp, xpMultiplier, computeHeat } from '@/engine';
import {
  MAX_FOCUS,
  STORY_CHAPTER_XP,
  STORY_COMPLETE_BONUS_XP,
  type Mission,
  type MissionExtras,
  type MissionTemplate,
  type Routine,
  type Story,
} from '@/game/missions';
import type { StatKey } from '@/hud/palette';

import { isScheduled, routineMissionId, routineStreak, spawnFromRoutine, streakBonus } from '@/todo/recurrence';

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
  stories: Story[];
  /** Recurring missions. */
  routines: Routine[];
  /** Unfinished to-dos you added yourself roll over to the next day instead of failing. */
  autoCarry: boolean;
  /** Hustles the player removed, as `id@date`, so they stay gone (calendar re-syncs included). */
  dismissed: string[];
  /** Addresses the player corrected on the Map tab: original location text → what to look up. */
  locationFixes: Record<string, string>;
  /** Home address from the Account tab; marked on the Map and used as the route start. */
  homeAddress: string;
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
  stories: [],
  routines: [],
  autoCarry: true,
  dismissed: [],
  locationFixes: {},
  homeAddress: '',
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
  | { type: 'acceptMission'; date: string; mission: MissionTemplate; optional?: boolean }
  | { type: 'setHome'; address: string }
  | { type: 'fixLocation'; original: string; address: string }
  | { type: 'dismissHustle'; date: string; id: string }
  | { type: 'importCalendar'; date: string; hustles: MissionTemplate[] }
  | { type: 'addStory'; date: string; title: string; stat: StatKey; chapters: string[] }
  | { type: 'completeChapter'; date: string; storyId: string; chapterId: string }
  | { type: 'removeStory'; storyId: string }
  | { type: 'completeMission'; date: string; id: string }
  | { type: 'addTodo'; date: string; on: string; mission: MissionTemplate & MissionExtras }
  | { type: 'updateMission'; date: string; id: string; patch: Pick<MissionExtras, 'priority' | 'dueTime' | 'remindBefore'> }
  | { type: 'startMission'; date: string; mission: MissionTemplate; optional?: boolean }
  | { type: 'toggleFocus'; date: string; id: string }
  | { type: 'addSubtask'; date: string; id: string; title: string }
  | { type: 'toggleSubtask'; date: string; id: string; subtaskId: string }
  | { type: 'removeSubtask'; date: string; id: string; subtaskId: string }
  | { type: 'removeTodo'; on: string; id: string }
  | { type: 'addRoutine'; date: string; routine: Omit<Routine, 'id'> }
  | { type: 'removeRoutine'; date: string; id: string }
  | { type: 'setAutoCarry'; on: boolean }
  | { type: 'rollover'; date: string }
  | { type: 'toggleCash' }
  | { type: 'reset' };

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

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
      const id = newId();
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
      const m: Mission = { ...action.mission, acceptedOn: action.date, dueOn: action.date, status: 'active', ...(action.optional ? { optional: true } : {}) };
      if (state.missions.some((x) => missionKey(x) === missionKey(m))) return state;
      return { ...state, missions: [...state.missions, m] };
    }
    case 'completeMission': {
      const target = state.missions.find((m) => m.id === action.id && m.acceptedOn === action.date && m.status === 'active');
      if (!target) return state;
      // Routines pay a streak bonus on top: the longer the run, the more each day is worth.
      const routine = target.recurId ? state.routines.find((r) => r.id === target.recurId) : undefined;
      const bonus = routine ? streakBonus(routineStreak(routine, state.missions, action.date).current) : 0;
      const xp = Math.round((target.xp + bonus) * xpMultiplier(computeHeat(state.heatEvents, action.date)));
      return {
        ...state,
        missions: state.missions.map((m) => (m === target ? { ...m, status: 'completed' } : m)),
        totalXp: state.totalXp + xp,
      };
    }
    case 'setHome':
      return { ...state, homeAddress: action.address.trim() };
    case 'fixLocation': {
      const address = action.address.trim();
      const fixes = { ...state.locationFixes };
      if (address && address !== action.original) fixes[action.original] = address;
      else delete fixes[action.original];
      return { ...state, locationFixes: fixes };
    }
    case 'dismissHustle': {
      // Removing isn't failing: an accepted, unfinished hustle just disappears. Finished ones keep their XP.
      const key = `${action.id}@${action.date}`;
      const done = state.missions.some((m) => m.id === action.id && m.acceptedOn === action.date && m.status === 'completed');
      if (done || state.dismissed.includes(key)) return state;
      const weekAgo = addDays(action.date, -7);
      return {
        ...state,
        dismissed: [...state.dismissed.filter((k) => k.slice(k.lastIndexOf('@') + 1) >= weekAgo), key],
        missions: state.missions.filter((m) => !(m.id === action.id && m.acceptedOn === action.date && m.status === 'active')),
      };
    }
    case 'importCalendar': {
      // Calendar appointments arrive as optional hustles: tapping Done earns XP, forgetting never costs anything.
      const gone = new Set(state.dismissed);
      const hustles = action.hustles.filter((h) => !gone.has(`${h.id}@${action.date}`));
      const incoming = new Set(hustles.map((h) => h.id));
      const kept = state.missions.filter(
        (m) => !(m.id.startsWith('cal:') && m.acceptedOn === action.date && m.status === 'active' && !incoming.has(m.id)),
      );
      const have = new Set(kept.filter((m) => m.acceptedOn === action.date).map((m) => m.id));
      const added: Mission[] = hustles
        .filter((h) => !have.has(h.id))
        .map((h) => ({ ...h, acceptedOn: action.date, dueOn: action.date, status: 'active', optional: true }));
      const refreshed = kept.map((m) => {
        const h = m.acceptedOn === action.date && m.status === 'active' ? hustles.find((x) => x.id === m.id) : undefined;
        return h ? { ...m, title: h.title, startsAt: h.startsAt, endsAt: h.endsAt, location: h.location, stat: h.stat, xp: h.xp } : m;
      });
      return { ...state, missions: [...refreshed, ...added] };
    }
    case 'addStory': {
      const title = action.title.trim();
      const chapters = action.chapters.map((c) => c.trim()).filter(Boolean);
      if (!title || !chapters.length) return state;
      const story: Story = {
        id: newId(),
        title,
        stat: action.stat,
        createdOn: action.date,
        chapters: chapters.map((c, i) => ({ id: `${i + 1}`, title: c })),
      };
      return { ...state, stories: [...state.stories, story] };
    }
    case 'completeChapter': {
      const story = state.stories.find((s) => s.id === action.storyId);
      const chapter = story?.chapters.find((c) => c.id === action.chapterId);
      if (!story || !chapter || chapter.doneOn) return state;
      const mult = xpMultiplier(computeHeat(state.heatEvents, action.date));
      const chapters = story.chapters.map((c) => (c === chapter ? { ...c, doneOn: action.date } : c));
      const finished = chapters.every((c) => c.doneOn);
      const xp = Math.round((STORY_CHAPTER_XP + (finished ? STORY_COMPLETE_BONUS_XP : 0)) * mult);
      const updated: Story = { ...story, chapters, ...(finished ? { completedOn: action.date } : {}) };
      return { ...state, stories: state.stories.map((s) => (s === story ? updated : s)), totalXp: state.totalXp + xp };
    }
    case 'removeStory':
      return { ...state, stories: state.stories.filter((s) => s.id !== action.storyId) };
    case 'addTodo': {
      const title = action.mission.title.trim();
      if (!title) return state;
      const m: Mission = { ...action.mission, title, acceptedOn: action.on, dueOn: action.on, status: 'active' };
      if (state.missions.some((x) => missionKey(x) === missionKey(m))) return state;
      return { ...state, missions: [...state.missions, m] };
    }
    case 'updateMission':
      return patchMission(state, action.date, action.id, (m) => {
        const next: Mission = { ...m, ...action.patch };
        (Object.keys(action.patch) as (keyof typeof action.patch)[]).forEach((k) => action.patch[k] === undefined && delete next[k]);
        return next;
      });
    case 'startMission': {
      // Start accepts the mission if needed, then flips its button to Done.
      const accepted = reducer(state, { type: 'acceptMission', date: action.date, mission: action.mission, optional: action.optional });
      return patchMission(accepted, action.date, action.mission.id, (m) => (m.status === 'active' && !m.started ? { ...m, started: true } : m));
    }
    case 'toggleFocus': {
      const focused = state.missions.filter((m) => m.acceptedOn === action.date && m.focus && m.status === 'active').length;
      return patchMission(state, action.date, action.id, (m) => {
        if (m.focus) {
          const { focus: _, ...rest } = m;
          return rest;
        }
        return focused >= MAX_FOCUS || m.status !== 'active' ? m : { ...m, focus: true };
      });
    }
    case 'addSubtask': {
      const title = action.title.trim();
      if (!title) return state;
      return patchMission(state, action.date, action.id, (m) => {
        const subs = m.subtasks ?? [];
        const id = `${Math.max(0, ...subs.map((x) => Number(x.id) || 0)) + 1}`;
        return { ...m, subtasks: [...subs, { id, title }] };
      });
    }
    case 'toggleSubtask':
      return patchMission(state, action.date, action.id, (m) => ({
        ...m,
        subtasks: (m.subtasks ?? []).map((x) => (x.id === action.subtaskId ? { ...x, done: !x.done } : x)),
      }));
    case 'removeSubtask':
      return patchMission(state, action.date, action.id, (m) => ({ ...m, subtasks: (m.subtasks ?? []).filter((x) => x.id !== action.subtaskId) }));
    case 'removeTodo':
      return { ...state, missions: state.missions.filter((m) => !(m.id === action.id && m.acceptedOn === action.on && m.status === 'active')) };
    case 'addRoutine': {
      const title = action.routine.title.trim();
      if (!title) return state;
      const routine: Routine = { ...action.routine, title, id: newId() };
      return spawnRoutines({ ...state, routines: [...state.routines, routine] }, action.date);
    }
    case 'removeRoutine': {
      // Past completions stay in history; today's unfinished copy goes away with the routine.
      const mid = routineMissionId(action.id);
      return {
        ...state,
        routines: state.routines.filter((r) => r.id !== action.id),
        missions: state.missions.filter((m) => !(m.id === mid && m.acceptedOn === action.date && m.status === 'active')),
      };
    }
    case 'setAutoCarry':
      return { ...state, autoCarry: action.on };
    case 'rollover':
      return rollover(state, action.date);
    case 'toggleCash':
      return { ...state, cashHidden: !state.cashHidden };
    case 'reset':
      return INITIAL_STATE;
  }
}

function patchMission(state: GameState, date: string, id: string, fn: (m: Mission) => Mission): GameState {
  let changed = false;
  const missions = state.missions.map((m) => {
    if (m.id !== id || m.acceptedOn !== date) return m;
    const next = fn(m);
    if (next !== m) changed = true;
    return next;
  });
  return changed ? { ...state, missions } : state;
}

/** Your own to-dos (added by hand or by Quick add), the ones that can roll over. */
export const isCarryable = (m: Mission) => m.id.startsWith('custom:') && !m.optional && !m.recurId;

/**
 * Active missions whose due day has passed: started side jobs always roll over, your own to-dos roll over to today when auto-carry is on;
 * optional ones and missed routine days lapse (the broken streak is the cost); everything else fails
 * and counts against Reliability.
 */
export function expireMissions(state: GameState, today: string): GameState {
  if (!state.missions.some((m) => m.status === 'active' && m.dueOn < today)) return state;
  const carry = state.autoCarry ?? true;
  const keys = new Set(state.missions.filter((m) => m.acceptedOn === today).map(missionKey));
  return {
    ...state,
    missions: state.missions.map((m) => {
      if (m.status !== 'active' || m.dueOn >= today) return m;
      // Your own side jobs stay put once started, until you finish or remove them.
      const sideJob = m.id.startsWith('side:');
      if ((sideJob || (carry && isCarryable(m))) && !keys.has(`${m.id}@${today}`)) {
        const { focus: _, ...rest } = m;
        return { ...rest, acceptedOn: today, dueOn: today, carried: (m.carried ?? 0) + 1 };
      }
      return { ...m, status: m.optional || m.recurId ? 'lapsed' : 'failed' };
    }),
  };
}

/** Puts today's copy of every routine scheduled for today on the board, once. */
export function spawnRoutines(state: GameState, today: string): GameState {
  const routines = state.routines ?? [];
  const have = new Set(state.missions.filter((m) => m.acceptedOn === today).map((m) => m.id));
  const gone = new Set(state.dismissed);
  const fresh = routines
    .filter((r) => isScheduled(r.rule, r.startsOn, today))
    .map((r) => spawnFromRoutine(r, today))
    .filter((m) => !have.has(m.id) && !gone.has(`${m.id}@${today}`));
  return fresh.length ? { ...state, missions: [...state.missions, ...fresh] } : state;
}

/** Start-of-day housekeeping: expire or carry yesterday's missions, then spawn today's routines. */
export function rollover(state: GameState, today: string): GameState {
  return spawnRoutines(expireMissions(state, today), today);
}
