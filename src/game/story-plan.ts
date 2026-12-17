import { addDays } from '@/data/dates';
import type { StatKey } from '@/hud/palette';
import { isScheduled, routineMissionId } from '@/todo/recurrence';

import type { Mission, Recurrence, Routine, Story, StoryPlan } from './missions';

/** Whole days from `from` to `to` (YYYY-MM-DD). */
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

const round1 = (n: number) => Math.round(n * 10) / 10;

/** "2.5 lb", "$250". Money units go in front. */
export function fmtAmount(n: number, unit: string): string {
  const u = unit.trim();
  if (u === '$') return `$${Math.round(n).toLocaleString('en-US')}`;
  const v = round1(n).toLocaleString('en-US');
  return u ? `${v} ${u}` : v;
}

/** Total days the plan covers, counting both the first and the last day. */
export const planDays = (p: Pick<StoryPlan, 'startsOn' | 'endsOn'>) => Math.max(1, daysBetween(p.startsOn, p.endsOn) + 1);

export const planWeeks = (p: Pick<StoryPlan, 'startsOn' | 'endsOn'>) => Math.max(1, Math.ceil(planDays(p) / 7));

/** +1 when the number should go up (save $1,000), -1 when it should go down (lose 10 lb). */
export const direction = (p: Pick<StoryPlan, 'start' | 'target'>) => (p.target >= p.start ? 1 : -1);

/** The first numbers shown on the New Story form: how much per week and per day. */
export function pacing(p: Pick<StoryPlan, 'start' | 'target' | 'startsOn' | 'endsOn'>) {
  const total = Math.abs(p.target - p.start);
  const days = planDays(p);
  return { total, days, weeks: days / 7, perWeek: (total * 7) / days, perDay: total / days };
}

/** Faster than the usual safe pace for body weight? Returns a friendly hint, or null. */
export function paceWarning(p: Pick<StoryPlan, 'start' | 'target' | 'startsOn' | 'endsOn' | 'unit'>): { text: string; weeks: number } | null {
  const unit = p.unit.trim().toLowerCase();
  const limit = unit === 'lb' || unit === 'lbs' ? 2 : unit === 'kg' ? 1 : 0;
  if (!limit || p.target >= p.start) return null;
  const { perWeek, total } = pacing(p);
  if (perWeek <= limit + 1e-9) return null;
  const weeks = Math.ceil(total / limit);
  return { text: `Faster than the usual 1–${limit} ${unit}/week.`, weeks };
}

/** Latest logged value on or before `date`, or the starting value. */
export function valueOn(p: StoryPlan, date: string): number {
  let v = p.start;
  for (const e of p.log) if (e.date <= date) v = e.value;
  return v;
}

/** Value at the end of the day before `date`. */
const valueBefore = (p: StoryPlan, date: string) => valueOn(p, addDays(date, -1));

/** Progress toward the target, 0..1 (can't go below 0; can go past 1). */
export function planProgress(p: StoryPlan, value: number): number {
  const total = p.target - p.start;
  if (total === 0) return 1;
  return Math.max(0, (value - p.start) / total);
}

/** One checkpoint per week: where the number should be at the end of each week. */
export function weeklyCheckpoints(p: Pick<StoryPlan, 'start' | 'target' | 'startsOn' | 'endsOn'>): number[] {
  const days = planDays(p);
  const weeks = Math.max(1, Math.ceil(days / 7));
  return Array.from({ length: weeks }, (_, i) => {
    const dayEnd = Math.min(days, (i + 1) * 7);
    return i === weeks - 1 ? p.target : round1(p.start + ((p.target - p.start) * dayEnd) / days);
  });
}

/** Chapter titles for those checkpoints: "Week 1 · reach 182.5 lb". */
export function checkpointChapters(p: Pick<StoryPlan, 'start' | 'target' | 'startsOn' | 'endsOn' | 'unit'>): { title: string; goal: number }[] {
  return weeklyCheckpoints(p).map((goal, i, all) => ({
    title: `Week ${i + 1} · reach ${fmtAmount(goal, p.unit)}${i === all.length - 1 ? ' 🏁' : ''}`,
    goal,
  }));
}

export type WeekInfo = {
  index: number;
  from: string;
  to: string;
  /** Amount needed this week, re-paced from where you stood when the week began. */
  need: number;
  /** Amount needed this week under the original plan. */
  planned: number;
  /** Amount gained (or lost, for weight) so far this week. */
  done: number;
};

/** Week `index` of the plan (0-based). */
export function weekInfo(p: StoryPlan, index: number, today: string): WeekInfo {
  const days = planDays(p);
  const from = addDays(p.startsOn, index * 7);
  const to = index * 7 + 6 >= days - 1 ? p.endsOn : addDays(from, 6);
  const weekDays = daysBetween(from, to) + 1;
  const dir = direction(p);
  const startValue = valueBefore(p, from);
  const left = (p.target - startValue) * dir;
  const daysLeft = Math.max(1, daysBetween(from, p.endsOn) + 1);
  const need = Math.max(0, (left * weekDays) / daysLeft);
  const planned = (Math.abs(p.target - p.start) * weekDays) / days;
  const end = today < to ? today : to;
  const done = (valueOn(p, end) - startValue) * dir;
  return { index, from, to, need, planned, done };
}

export type PlanStatus = 'ahead' | 'on' | 'behind' | 'done' | 'late';

export type PlanSummary = {
  current: number;
  progress: number;
  weekIndex: number;
  weeks: number;
  daysLeft: number;
  week: WeekInfo;
  /** Weeks before this one, for the timeline. */
  past: WeekInfo[];
  status: PlanStatus;
  /** How far into this week you should be by today, 0..1 (the marker on the week bar). */
  expectedInWeek: number;
  /** Last week fell short and the weekly need went up. */
  repace: { short: number; was: number; now: number } | null;
};

export function planSummary(p: StoryPlan, today: string): PlanSummary {
  const weeks = planWeeks(p);
  const clamped = today < p.startsOn ? p.startsOn : today > p.endsOn ? p.endsOn : today;
  const weekIndex = Math.min(weeks - 1, Math.max(0, Math.floor(daysBetween(p.startsOn, clamped) / 7)));
  const week = weekInfo(p, weekIndex, today);
  const past = Array.from({ length: weekIndex }, (_, i) => weekInfo(p, i, today));
  const current = valueOn(p, today);
  const progress = planProgress(p, current);
  const daysLeft = daysBetween(today, p.endsOn);
  const elapsed = Math.min(planDays(p), Math.max(0, daysBetween(p.startsOn, today) + 1));
  const expected = elapsed / planDays(p);
  let status: PlanStatus;
  if (progress >= 1 - 1e-9) status = 'done';
  else if (daysLeft < 0) status = 'late';
  else if (progress >= expected + 0.05) status = 'ahead';
  else if (progress >= expected - 0.05) status = 'on';
  else status = 'behind';
  const weekLen = daysBetween(week.from, week.to) + 1;
  const expectedInWeek = Math.min(1, Math.max(0, (daysBetween(week.from, clamped) + 1) / weekLen));
  const prev = past.at(-1);
  const short = prev ? prev.need - prev.done : 0;
  const repace =
    prev && short > 1e-6 && week.need > week.planned + 1e-6 && p.ackWeek !== weekIndex
      ? { short, was: week.planned, now: week.need }
      : null;
  return { current, progress, weekIndex, weeks, daysLeft, week, past, status, expectedInWeek, repace };
}

/** Story missions this week: how many scheduled, how many done (up to today). */
export function missionsThisWeek(routines: Routine[], missions: Mission[], ids: string[], from: string, to: string): { done: number; of: number } {
  const linked = routines.filter((r) => ids.includes(r.id));
  let of = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) for (const r of linked) if (isScheduled(r.rule, r.startsOn, d)) of++;
  const mids = new Set(linked.map((r) => routineMissionId(r.id)));
  const done = missions.filter((m) => mids.has(m.id) && m.status === 'completed' && m.acceptedOn >= from && m.acceptedOn <= to).length;
  return { done, of };
}

/** Which story (if any) a routine mission belongs to. */
export function storyForMission(stories: Story[], m: Pick<Mission, 'recurId'>): Story | undefined {
  if (!m.recurId) return undefined;
  return stories.find((s) => !s.completedOn && s.plan?.routineIds.includes(m.recurId!));
}

export type MissionIdea = { title: string; stat: StatKey; xp: number; rule: Recurrence; deposit?: number; on: boolean };

const DAILY: Recurrence = { kind: 'daily' };
const WEEKDAYS: Recurrence = { kind: 'weekdays' };
const MONDAYS: Recurrence = { kind: 'weekly', days: [1] };

/** Daily missions that would move this story along. Plain rules, no network. */
export function suggestMissions(input: { title: string; stat: StatKey; unit: string; start: number; target: number; perWeek: number }): MissionIdea[] {
  const t = input.title.toLowerCase();
  const unit = input.unit.trim().toLowerCase();
  const money = unit === '$' || input.stat === 'money' || /\$|save|saving|debt|pay off|budget/.test(t);
  const weight = unit === 'lb' || unit === 'lbs' || unit === 'kg' || /lose|weight|\blbs?\b|pounds|kg/.test(t);
  if (weight && input.target < input.start) {
    return [
      { title: 'Work out 30 min', stat: 'health', xp: 40, rule: DAILY, on: true },
      { title: 'Stick to my diet today', stat: 'health', xp: 30, rule: DAILY, on: true },
      { title: 'Weigh in', stat: 'health', xp: 20, rule: MONDAYS, on: true },
      { title: 'Walk 8,000 steps', stat: 'health', xp: 25, rule: WEEKDAYS, on: false },
    ];
  }
  if (money && input.target > input.start) {
    // Spread the week's amount over 5 weekday deposits, rounded up to $5.
    const each = Math.max(5, Math.ceil(input.perWeek / 5 / 5) * 5);
    return [
      { title: `Move $${each} to savings`, stat: 'money', xp: 30, rule: WEEKDAYS, deposit: each, on: true },
      { title: 'No takeout today', stat: 'money', xp: 30, rule: DAILY, on: true },
      { title: "Review yesterday's spending", stat: 'money', xp: 20, rule: DAILY, on: false },
    ];
  }
  if (money) {
    return [
      { title: 'Pay something toward it', stat: 'money', xp: 30, rule: WEEKDAYS, on: true },
      { title: 'No takeout today', stat: 'money', xp: 30, rule: DAILY, on: true },
    ];
  }
  switch (input.stat) {
    case 'health':
      return [
        { title: 'Work out 30 min', stat: 'health', xp: 40, rule: DAILY, on: true },
        { title: 'Lights out by 11', stat: 'health', xp: 25, rule: DAILY, on: false },
      ];
    case 'skills':
      return [
        { title: 'Practice 30 min', stat: 'skills', xp: 40, rule: DAILY, on: true },
        { title: 'Log what I learned', stat: 'skills', xp: 20, rule: WEEKDAYS, on: false },
      ];
    case 'reputation':
      return [
        { title: 'Reach out to one person', stat: 'reputation', xp: 30, rule: DAILY, on: true },
        { title: 'Follow through on a promise', stat: 'reputation', xp: 30, rule: WEEKDAYS, on: false },
      ];
    default:
      return [];
  }
}
