import { addDays } from '@/data/dates';
import { STREAK_BONUS_CAP, STREAK_BONUS_PER_DAY, type Mission, type Recurrence, type Routine } from '@/game/missions';

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Day of week for a YYYY-MM-DD date, 0 = Sunday. */
export const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

const daysFrom = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

export function isScheduled(rule: Recurrence, startsOn: string, date: string): boolean {
  if (date < startsOn) return false;
  switch (rule.kind) {
    case 'daily':
      return true;
    case 'weekdays': {
      const d = weekday(date);
      return d >= 1 && d <= 5;
    }
    case 'weekly':
      return rule.days.includes(weekday(date));
    case 'interval':
      return daysFrom(startsOn, date) % Math.max(1, rule.every) === 0;
  }
}

export function describeRule(rule: Recurrence): string {
  switch (rule.kind) {
    case 'daily':
      return 'Every day';
    case 'weekdays':
      return 'Weekdays';
    case 'weekly':
      return rule.days.length === 7 ? 'Every day' : `Every ${[...rule.days].sort().map((d) => WEEKDAY_SHORT[d]).join(', ')}`;
    case 'interval':
      return rule.every === 1 ? 'Every day' : `Every ${rule.every} days`;
  }
}

export const routineMissionId = (routineId: string) => `rec:${routineId}`;

const MAX_LOOKBACK = 400;

/**
 * Current streak: scheduled days completed in a row, counting back from today.
 * Today only counts once it's done; an unfinished today doesn't break the streak yet.
 */
export function routineStreak(routine: Routine, missions: Mission[], today: string): { current: number; best: number } {
  const id = routineMissionId(routine.id);
  const done = new Set(missions.filter((m) => m.id === id && m.status === 'completed').map((m) => m.acceptedOn));
  let current = 0;
  let broken = false;
  let best = 0;
  let run = 0;
  // Walk forward from the start for the best run, backward from today for the current one.
  const span = Math.min(MAX_LOOKBACK, Math.max(0, daysFrom(routine.startsOn, today)));
  for (let i = span; i >= 0; i--) {
    const d = addDays(today, -i);
    if (!isScheduled(routine.rule, routine.startsOn, d)) continue;
    if (done.has(d)) run++;
    else if (d !== today) run = 0;
    best = Math.max(best, run);
  }
  for (let i = 0; i <= span && !broken; i++) {
    const d = addDays(today, -i);
    if (!isScheduled(routine.rule, routine.startsOn, d)) continue;
    if (done.has(d)) current++;
    else if (d !== today) broken = true;
  }
  return { current, best };
}

export const streakBonus = (streakBefore: number) => Math.min(STREAK_BONUS_CAP, streakBefore * STREAK_BONUS_PER_DAY);

/** Today's copy of a routine, ready to go on the board. */
export function spawnFromRoutine(r: Routine, date: string): Mission {
  return {
    id: routineMissionId(r.id),
    stat: r.stat,
    tier: 'hustle',
    title: r.title,
    xp: r.xp,
    recurId: r.id,
    acceptedOn: date,
    dueOn: date,
    status: 'active',
    ...(r.priority ? { priority: r.priority } : {}),
    ...(r.dueTime ? { dueTime: r.dueTime } : {}),
    ...(r.remindBefore !== undefined ? { remindBefore: r.remindBefore } : {}),
    ...(r.location ? { location: r.location } : {}),
    ...(r.subtasks?.length ? { subtasks: r.subtasks.map((t, i) => ({ id: `${i + 1}`, title: t })) } : {}),
  };
}
