import type { StatKey } from '@/hud/palette';

export type MissionTier = 'hustle' | 'job' | 'heist' | 'story';

export type MissionTemplate = {
  id: string;
  stat: StatKey;
  tier: MissionTier;
  title: string;
  xp: number;
  /** Calendar hustles: when the appointment starts (ISO). */
  startsAt?: string;
  /** Calendar hustles: when the appointment ends (ISO). */
  endsAt?: string;
  /** Address or place name, shown on the Map tab. */
  location?: string;
};

export type Priority = 'high' | 'med' | 'low';

export type Subtask = { id: string; title: string; done?: boolean };

/** To-do extras a mission can carry. All optional, so older saves load unchanged. */
export type MissionExtras = {
  priority?: Priority;
  /** Due time on the mission's day, as HH:MM (24h, local). */
  dueTime?: string;
  /** Minutes before `dueTime` to send a reminder. Unset or negative means no reminder. */
  remindBefore?: number;
  subtasks?: Subtask[];
  /** Pressed Start: the mission is under way and Done is offered. */
  started?: boolean;
  /** One of today's Top 3 focus picks. */
  focus?: boolean;
  /** How many times an unfinished to-do rolled over to the next day. */
  carried?: number;
  /** Set when the mission was spawned by a routine (recurring mission). */
  recurId?: string;
};

export type Mission = MissionTemplate &
  MissionExtras & {
    acceptedOn: string;
    dueOn: string;
    /** Optional side jobs never count against Reliability: unfinished ones lapse instead of failing. */
    optional?: boolean;
    status: 'active' | 'completed' | 'failed' | 'lapsed';
    /** XP actually paid out on completion, after Heat. */
    earnedXp?: number;
  };

export type Recurrence =
  | { kind: 'daily' }
  | { kind: 'weekdays' }
  /** Days of week, 0 = Sunday. */
  | { kind: 'weekly'; days: number[] }
  | { kind: 'interval'; every: number };

/** A recurring mission: it puts a fresh copy on the board every day it is scheduled. */
export type Routine = {
  id: string;
  title: string;
  stat: StatKey;
  xp: number;
  rule: Recurrence;
  /** First day it runs; interval rules count from here. */
  startsOn: string;
  priority?: Priority;
  dueTime?: string;
  remindBefore?: number;
  location?: string;
  subtasks?: string[];
};

export const MAX_FOCUS = 3;
/** Routine streak bonus: +5 XP per day already on the streak, capped. */
export const STREAK_BONUS_PER_DAY = 5;
export const STREAK_BONUS_CAP = 50;

/** A long-term goal the player writes, split into chapters. */
export type Story = {
  id: string;
  title: string;
  stat: StatKey;
  createdOn: string;
  /** `xp`/`stat`: what finishing the chapter paid out, so unmarking it can take exactly that back. */
  chapters: { id: string; title: string; doneOn?: string; xp?: number; stat?: StatKey; /** Plan checkpoint this chapter stands for; ticks itself when reached. */ goal?: number }[];
  completedOn?: string;
  /** A number to hit by an end date (lose 10 lb, save $1,000). Older stories have none. */
  plan?: StoryPlan;
  /** Chapters hidden on the Missions screen; remembered across visits. */
  collapsed?: boolean;
};

/** The timeline behind a story: from `start` to `target` between two dates. */
export type StoryPlan = {
  unit: string;
  start: number;
  target: number;
  startsOn: string;
  endsOn: string;
  /** 'reading': you enter the new number (a weigh-in). 'total': you add an amount (a deposit). */
  mode: 'reading' | 'total';
  /** Every check-in, as the value after it. */
  log: { date: string; value: number }[];
  /** Routines made for this story: its daily missions. */
  routineIds: string[];
  /** Routine id → amount that finishing that mission adds (Move $50 to savings). */
  deposits?: Record<string, number>;
  /** Week index whose "behind, re-paced" notice was answered. */
  ackWeek?: number;
};

export const STORY_CHAPTER_XP = 100;
export const STORY_COMPLETE_BONUS_XP = 500;

/** Starter pool of daily Hustles. Real missions are generated server-side later. */
export const HUSTLES: MissionTemplate[] = [
  { id: 'walk-8k', stat: 'health', tier: 'hustle', title: 'Walk 8,000 steps', xp: 40 },
  { id: 'lights-out', stat: 'health', tier: 'hustle', title: 'Lights out before 23:30', xp: 30 },
  { id: 'hydrate', stat: 'health', tier: 'hustle', title: 'Drink 2 litres of water', xp: 25 },
  { id: 'no-takeout', stat: 'money', tier: 'hustle', title: 'No takeout today', xp: 35 },
  { id: 'stash-20', stat: 'money', tier: 'hustle', title: 'Move $20 into savings', xp: 40 },
  { id: 'review-spend', stat: 'money', tier: 'hustle', title: "Review yesterday's spending", xp: 25 },
  { id: 'practice-30', stat: 'skills', tier: 'hustle', title: 'Practice a skill for 30 minutes', xp: 40 },
  { id: 'learn-one', stat: 'skills', tier: 'hustle', title: 'Learn one new thing and note it', xp: 25 },
  { id: 'call-crew', stat: 'reputation', tier: 'hustle', title: 'Call or meet a friend', xp: 35 },
  { id: 'keep-promise', stat: 'reputation', tier: 'hustle', title: 'Follow through on a promise', xp: 40 },
  { id: 'help-out', stat: 'reputation', tier: 'hustle', title: 'Help someone without being asked', xp: 30 },
];

/** Small deterministic hash so the same day offers the same board. */
function seed(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Three Hustles for the day, steered toward the weakest stat: two from the lowest-scoring stat,
 * one from the rest. Stats with no score count as weakest so new players are nudged to log them.
 */
export function dailyBoard(today: string, scores: Record<StatKey, number | null>): MissionTemplate[] {
  const stats = (Object.keys(scores) as StatKey[]).sort((a, b) => (scores[a] ?? -1) - (scores[b] ?? -1));
  const weakest = stats[0];
  const s = seed(today);
  const fromWeakest = HUSTLES.filter((m) => m.stat === weakest);
  const others = HUSTLES.filter((m) => m.stat !== weakest);
  const pick = <T,>(xs: T[], n: number) => xs.at(n % xs.length) as T;
  const a = pick(fromWeakest, s);
  const b = pick(fromWeakest.filter((m) => m !== a), s >>> 3);
  const c = pick(others, s >>> 7);
  return [a, b, c];
}

/** Everything in the pool that isn't on today's board: take any of them for extra XP, no penalty if skipped. */
export function optionalBoard(today: string, scores: Record<StatKey, number | null>): MissionTemplate[] {
  const board = new Set(dailyBoard(today, scores).map((m) => m.id));
  return HUSTLES.filter((m) => !board.has(m.id));
}
