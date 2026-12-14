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

export type Mission = MissionTemplate & {
  acceptedOn: string;
  dueOn: string;
  /** Optional side jobs never count against Reliability: unfinished ones lapse instead of failing. */
  optional?: boolean;
  status: 'active' | 'completed' | 'failed' | 'lapsed';
  /** XP actually paid out on completion, after Heat. */
  earnedXp?: number;
};

/** A long-term goal the player writes, split into chapters. */
export type Story = {
  id: string;
  title: string;
  stat: StatKey;
  createdOn: string;
  /** `xp`/`stat`: what finishing the chapter paid out, so unmarking it can take exactly that back. */
  chapters: { id: string; title: string; doneOn?: string; xp?: number; stat?: StatKey }[];
  completedOn?: string;
  /** Chapters hidden on the Missions screen; remembered across visits. */
  collapsed?: boolean;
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
