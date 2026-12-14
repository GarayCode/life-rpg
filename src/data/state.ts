import type { HealthDay, HeatEvent, HeatEventType, MoneySnapshot, Skill } from '@/engine';
import { practiceXp, xpMultiplier, computeHeat } from '@/engine';
import { STORY_CHAPTER_XP, STORY_COMPLETE_BONUS_XP, type Mission, type MissionTemplate, type Story } from '@/game/missions';
import type { StatKey } from '@/hud/palette';

import { addDays } from './dates';

export type PracticeLog = { date: string; skillId: string; minutes: number; xp: number };
export type HustleEdit = { title: string; stat: StatKey; xp: number };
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
  /** Your edits to built-in hustles (name, stat, XP), by hustle id. Applied wherever the hustle shows up. */
  hustleEdits: Record<string, HustleEdit>;
  /** Your own side jobs (+ SIDE JOB). They show up every day alongside the built-in ones. */
  sideJobs: MissionTemplate[];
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
  hustleEdits: {},
  sideJobs: [],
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
  | { type: 'uncompleteChapter'; storyId: string; chapterId: string }
  | { type: 'removeStory'; storyId: string }
  | { type: 'toggleStoryCollapsed'; storyId: string }
  | { type: 'moveStory'; storyId: string; toIndex: number }
  | { type: 'editStory'; storyId: string; title: string; stat: StatKey; chapters: { id?: string; title: string }[] }
  | { type: 'editHustle'; id: string; edit: HustleEdit | null }
  | { type: 'saveSideJob'; id?: string; title: string; stat: StatKey; xp: number }
  | { type: 'removeSideJob'; id: string }
  | { type: 'editMission'; date: string; id: string; title: string; stat: StatKey; xp: number; location: string }
  | { type: 'completeMission'; date: string; id: string }
  | { type: 'toggleCash' }
  | { type: 'reset' };

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const missionKey = (m: { id: string; acceptedOn: string }) => `${m.id}@${m.acceptedOn}`;

export function reducer(state: GameState, action: Action): GameState {
  switch (action.type) {
    case 'hydrate':
      return { ...INITIAL_STATE, ...action.state, statXp: { ...INITIAL_STATE.statXp, ...action.state.statXp }, hustleEdits: action.state.hustleEdits ?? {}, sideJobs: action.state.sideJobs ?? [] };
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
        missions: state.missions.map((m) => (m === target ? { ...m, status: 'completed', earnedXp: xp } : m)),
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
      const finished = story.chapters.every((c) => c === chapter || c.doneOn);
      const xp = Math.round((STORY_CHAPTER_XP + (finished ? STORY_COMPLETE_BONUS_XP : 0)) * mult);
      const chapters = story.chapters.map((c) => (c === chapter ? { ...c, doneOn: action.date, xp, stat: story.stat } : c));
      const updated: Story = { ...story, chapters, ...(finished ? { completedOn: action.date } : {}) };
      return {
        ...state,
        stories: state.stories.map((s) => (s === story ? updated : s)),
        totalXp: state.totalXp + xp,
        statXp: { ...state.statXp, [story.stat]: (state.statXp[story.stat] ?? 0) + xp },
      };
    }
    case 'uncompleteChapter': {
      // Unmarking takes back exactly what the chapter paid, so ticking on and off can't farm XP.
      const story = state.stories.find((s) => s.id === action.storyId);
      const chapter = story?.chapters.find((c) => c.id === action.chapterId);
      if (!story || !chapter?.doneOn || story.completedOn) return state;
      const xp = chapter.xp ?? STORY_CHAPTER_XP;
      const stat = chapter.stat ?? story.stat;
      const { doneOn: _d, xp: _x, stat: _s, ...open } = chapter;
      return {
        ...state,
        stories: state.stories.map((s) => (s === story ? { ...s, chapters: s.chapters.map((c) => (c === chapter ? open : c)) } : s)),
        totalXp: Math.max(0, state.totalXp - xp),
        statXp: { ...state.statXp, [stat]: Math.max(0, (state.statXp[stat] ?? 0) - xp) },
      };
    }
    case 'editStory': {
      const story = state.stories.find((s) => s.id === action.storyId);
      const title = action.title.trim();
      if (!story || !title) return state;
      const byId = new Map(story.chapters.map((c) => [c.id, c]));
      const kept = action.chapters
        .map((c) => ({ ...c, title: c.title.trim() }))
        .filter((c) => c.title || (c.id && byId.get(c.id)?.doneOn));
      // Finished chapters keep their place and date; only unfinished ones can be dropped.
      const finished = story.chapters.filter((c) => c.doneOn);
      if (finished.some((c) => !kept.some((k) => k.id === c.id))) return state;
      let next = Math.max(0, ...story.chapters.map((c) => Number(c.id) || 0));
      const chapters = kept.map((c) => {
        const old = c.id ? byId.get(c.id) : undefined;
        return old ? { ...old, title: c.title || old.title } : { id: `${++next}`, title: c.title };
      });
      // A story must keep something left to do; finishing happens by ticking chapters, not by editing.
      if (!chapters.some((c) => !c.doneOn)) return state;
      return { ...state, stories: state.stories.map((s) => (s === story ? { ...s, title, stat: action.stat, chapters } : s)) };
    }
    case 'saveSideJob': {
      const title = action.title.trim();
      if (!title) return state;
      const xp = Math.max(5, Math.min(200, Math.round(action.xp) || 0));
      if (action.id) {
        return { ...state, sideJobs: state.sideJobs.map((j) => (j.id === action.id ? { ...j, title, stat: action.stat, xp } : j)) };
      }
      const job: MissionTemplate = { id: `side:${newId()}`, stat: action.stat, tier: 'hustle', title, xp };
      return { ...state, sideJobs: [...state.sideJobs, job] };
    }
    case 'removeSideJob':
      return { ...state, sideJobs: state.sideJobs.filter((j) => j.id !== action.id) };
    case 'editHustle': {
      const edits = { ...state.hustleEdits };
      const title = action.edit?.title.trim();
      if (action.edit && title) edits[action.id] = { ...action.edit, title, xp: Math.max(5, Math.min(200, Math.round(action.edit.xp) || 0)) };
      else delete edits[action.id];
      return { ...state, hustleEdits: edits };
    }
    case 'editMission': {
      const title = action.title.trim();
      if (!title) return state;
      const place = action.location.trim();
      const xp = Math.max(5, Math.min(200, Math.round(action.xp) || 0));
      return {
        ...state,
        missions: state.missions.map((m) => {
          if (m.id !== action.id || m.acceptedOn !== action.date || m.status !== 'active') return m;
          const { location: _old, ...rest } = m;
          return { ...rest, title, stat: action.stat, xp, ...(place ? { location: place } : {}) };
        }),
      };
    }
    case 'moveStory': {
      // Order among unfinished stories; finished ones keep their place after them.
      const open = state.stories.filter((s) => !s.completedOn);
      const from = open.findIndex((s) => s.id === action.storyId);
      if (from < 0) return state;
      const [story] = open.splice(from, 1);
      open.splice(Math.max(0, Math.min(open.length, action.toIndex)), 0, story);
      return { ...state, stories: [...open, ...state.stories.filter((s) => s.completedOn)] };
    }
    case 'toggleStoryCollapsed':
      return { ...state, stories: state.stories.map((s) => (s.id === action.storyId ? { ...s, collapsed: !s.collapsed } : s)) };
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

/** A built-in hustle with your edits (name, stat, XP) applied. */
export function withEdits(m: MissionTemplate, edits: Record<string, HustleEdit>): MissionTemplate {
  const e = edits[m.id];
  return e ? { ...m, ...e } : m;
}
