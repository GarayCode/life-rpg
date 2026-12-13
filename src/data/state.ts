import type { HealthDay, HeatEvent, HeatEventType, MoneySnapshot, Skill } from '@/engine';
import { practiceXp, xpMultiplier, computeHeat } from '@/engine';
import { STORY_CHAPTER_XP, STORY_COMPLETE_BONUS_XP, type Mission, type MissionTemplate, type Story } from '@/game/missions';
import type { StatKey } from '@/hud/palette';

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
  /** Hustles the player removed, as `id@date`, so they stay gone (calendar re-syncs included). */
  dismissed: string[];
  /** Addresses the player corrected on the Map tab: original location text → what to look up. */
  locationFixes: Record<string, string>;
  /** Home address from the Account tab; marked on the Map and used as the route start. */
  homeAddress: string;
  totalXp: number;
  /** XP earned from completed missions, per stat category. */
  statXp: Record<StatKey, number>;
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
  dismissed: [],
  locationFixes: {},
  homeAddress: '',
  totalXp: 0,
  statXp: { health: 0, money: 0, skills: 0, reputation: 0 },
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
  | { type: 'toggleCash' }
  | { type: 'reset' };

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const missionKey = (m: { id: string; acceptedOn: string }) => `${m.id}@${m.acceptedOn}`;

export function reducer(state: GameState, action: Action): GameState {
  switch (action.type) {
    case 'hydrate':
      return { ...INITIAL_STATE, ...action.state, statXp: { ...INITIAL_STATE.statXp, ...action.state.statXp } };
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
      const xp = Math.round(target.xp * xpMultiplier(computeHeat(state.heatEvents, action.date)));
      return {
        ...state,
        missions: state.missions.map((m) => (m === target ? { ...m, status: 'completed' } : m)),
        totalXp: state.totalXp + xp,
        statXp: { ...state.statXp, [target.stat]: (state.statXp[target.stat] ?? 0) + xp },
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
      return {
        ...state,
        stories: state.stories.map((s) => (s === story ? updated : s)),
        totalXp: state.totalXp + xp,
        statXp: { ...state.statXp, [story.stat]: (state.statXp[story.stat] ?? 0) + xp },
      };
    }
    case 'removeStory':
      return { ...state, stories: state.stories.filter((s) => s.id !== action.storyId) };
    case 'toggleCash':
      return { ...state, cashHidden: !state.cashHidden };
    case 'reset':
      return INITIAL_STATE;
  }
}

/** Active missions whose due day has passed become failed (they count against Reliability). */
export function expireMissions(state: GameState, today: string): GameState {
  if (!state.missions.some((m) => m.status === 'active' && m.dueOn < today)) return state;
  return {
    ...state,
    missions: state.missions.map((m) =>
      m.status === 'active' && m.dueOn < today ? { ...m, status: m.optional ? 'lapsed' : 'failed' } : m,
    ),
  };
}
