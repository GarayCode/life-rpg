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
  type Recurrence,
  type Story,
  type StoryPlan,
} from '@/game/missions';
import { checkpointChapters, direction, valueOn } from '@/game/story-plan';
import type { StatKey } from '@/hud/palette';

import { isScheduled, routineMissionId, routineStreak, spawnFromRoutine, streakBonus } from '@/todo/recurrence';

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
  /** Recurring missions. */
  routines: Routine[];
  /** Unfinished to-dos you added yourself roll over to the next day instead of failing. */
  autoCarry: boolean;
  /** Routines section on the Missions tab is folded shut. */
  routinesCollapsed?: boolean;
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
  routines: [],
  autoCarry: true,
  dismissed: [],
  locationFixes: {},
  homeAddress: '',
  totalXp: 0,
  statXp: { health: 0, money: 0, skills: 0, reputation: 0 },
  cashHidden: true,
};

export type StoryMissionInput = { title: string; stat: StatKey; xp: number; rule: Recurrence; deposit?: number };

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
  | {
      type: 'addStory';
      date: string;
      title: string;
      stat: StatKey;
      chapters: string[];
      /** With a plan, chapters become one checkpoint per week and `chapters` is ignored. */
      plan?: Pick<StoryPlan, 'unit' | 'start' | 'target' | 'endsOn' | 'mode'>;
      /** Daily missions to create as routines linked to the story. */
      missions?: StoryMissionInput[];
    }
  | { type: 'logStoryProgress'; date: string; storyId: string; value: number }
  /** Answer the "behind, re-paced" notice: keep the date, or push the end date back. */
  | { type: 'answerRepace'; storyId: string; week: number; extendDays?: number }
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
  | { type: 'toggleRoutinesCollapsed' }
  | { type: 'rollover'; date: string }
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
      // Routines pay a streak bonus on top: the longer the run, the more each day is worth.
      const routine = target.recurId ? state.routines.find((r) => r.id === target.recurId) : undefined;
      const bonus = routine ? streakBonus(routineStreak(routine, state.missions, action.date).current) : 0;
      const xp = Math.round((target.xp + bonus) * xpMultiplier(computeHeat(state.heatEvents, action.date)));
      // A story mission like "Move $50 to savings" also logs that deposit on its story.
      const depositStory = target.recurId ? state.stories.find((s) => !s.completedOn && s.plan?.deposits?.[target.recurId!]) : undefined;
      const paid: GameState = depositStory
        ? logProgress(state, depositStory.id, action.date, (v) => v + depositStory.plan!.deposits![target.recurId!])
        : state;
      return {
        ...paid,
        missions: state.missions.map((m) => (m === target ? { ...m, status: 'completed', earnedXp: xp } : m)),
        // A finished side job is done for good.
        ...(target.id.startsWith('side:') ? { sideJobs: state.sideJobs.filter((j) => j.id !== target.id) } : {}),
        totalXp: paid.totalXp + xp,
        statXp: { ...paid.statXp, [target.stat]: (paid.statXp[target.stat] ?? 0) + xp },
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
      const p = action.plan;
      const planOk = !!p && Number.isFinite(p.start) && Number.isFinite(p.target) && p.start !== p.target && p.endsOn > action.date;
      if (!title || (!chapters.length && !planOk)) return state;
      const id = newId();
      if (!planOk) {
        const story: Story = { id, title, stat: action.stat, createdOn: action.date, chapters: chapters.map((c, i) => ({ id: `${i + 1}`, title: c })) };
        return { ...state, stories: [...state.stories, story] };
      }
      const routines: Routine[] = [];
      const deposits: Record<string, number> = {};
      (action.missions ?? []).forEach((m, i) => {
        const name = m.title.trim();
        if (!name) return;
        const rid = `${id}-m${i}`;
        routines.push({ id: rid, title: name, stat: m.stat, xp: m.xp, rule: m.rule, startsOn: action.date });
        if (m.deposit && m.deposit > 0) deposits[rid] = m.deposit;
      });
      const plan: StoryPlan = {
        ...p!,
        unit: p!.unit.trim(),
        startsOn: action.date,
        log: [],
        routineIds: routines.map((r) => r.id),
        ...(Object.keys(deposits).length ? { deposits } : {}),
      };
      const story: Story = {
        id,
        title,
        stat: action.stat,
        createdOn: action.date,
        plan,
        // Starts as the compact summary; tap to see the full status.
        collapsed: true,
        chapters: checkpointChapters(plan).map((c, i) => ({ id: `${i + 1}`, title: c.title, goal: c.goal })),
      };
      return spawnRoutines({ ...state, stories: [...state.stories, story], routines: [...state.routines, ...routines] }, action.date);
    }
    case 'logStoryProgress': {
      if (!Number.isFinite(action.value)) return state;
      return logProgress(state, action.storyId, action.date, () => action.value);
    }
    case 'answerRepace': {
      return {
        ...state,
        stories: state.stories.map((s) =>
          s.id === action.storyId && s.plan
            ? {
                ...s,
                plan: {
                  ...s.plan,
                  ackWeek: action.week,
                  ...(action.extendDays ? { endsOn: addDays(s.plan.endsOn, action.extendDays) } : {}),
                },
              }
            : s,
        ),
      };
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
      return {
        ...state,
        sideJobs: state.sideJobs.filter((j) => j.id !== action.id),
        missions: state.missions.filter((m) => !(m.id === action.id && m.status === 'active')),
      };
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
    case 'removeStory': {
      // The story's own daily missions go with it; finished ones stay in history.
      const ids = new Set(state.stories.find((s) => s.id === action.storyId)?.plan?.routineIds ?? []);
      const mids = new Set([...ids].map(routineMissionId));
      return {
        ...state,
        stories: state.stories.filter((s) => s.id !== action.storyId),
        routines: state.routines.filter((r) => !ids.has(r.id)),
        missions: state.missions.filter((m) => !(mids.has(m.id) && m.status === 'active')),
      };
    }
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
    case 'toggleRoutinesCollapsed':
      return { ...state, routinesCollapsed: !state.routinesCollapsed };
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

/**
 * Adds a check-in to a story's plan, then ticks every weekly chapter whose checkpoint is now reached
 * (paying chapter XP). The last chapter is left for you to tick, since that finishes the story.
 */
function logProgress(state: GameState, storyId: string, date: string, next: (current: number) => number): GameState {
  const story = state.stories.find((s) => s.id === storyId);
  if (!story?.plan || story.completedOn) return state;
  const plan = story.plan;
  const value = next(valueOn(plan, date));
  // One check-in per day: a later one the same day replaces it.
  const log = [...plan.log.filter((e) => e.date !== date), { date, value }].sort((a, b) => a.date.localeCompare(b.date));
  let out: GameState = { ...state, stories: state.stories.map((s) => (s === story ? { ...s, plan: { ...plan, log } } : s)) };
  const dir = direction(plan);
  const last = story.chapters.at(-1);
  for (const c of story.chapters) {
    if (c === last || c.doneOn || c.goal === undefined) continue;
    if ((value - c.goal) * dir >= -1e-9) out = reducer(out, { type: 'completeChapter', date, storyId, chapterId: c.id });
  }
  return out;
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

/** Your own unfinished to-dos and started side jobs move to the next day instead of lapsing. */
export const isCarryable = (m: Mission) => !m.recurId && ((m.id.startsWith('custom:') && !m.optional) || m.id.startsWith('side:'));

/**
 * Active missions whose due day has passed: your own to-dos roll over to today when auto-carry is on;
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
      if (carry && isCarryable(m) && !keys.has(`${m.id}@${today}`)) {
        const { focus: _, ...rest } = m;
        return { ...rest, acceptedOn: today, dueOn: today, carried: (m.carried ?? 0) + 1 };
      }
      return { ...m, status: m.optional || m.recurId ? 'lapsed' : 'failed' };
    }),
  };
}

/** A built-in hustle with your edits (name, stat, XP) applied. */
export function withEdits(m: MissionTemplate, edits: Record<string, HustleEdit>): MissionTemplate {
  const e = edits[m.id];
  return e ? { ...m, ...e } : m;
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
