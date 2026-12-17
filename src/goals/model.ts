import { addDays } from '@/data/dates';
import type { Action, GameState } from '@/data/state';
import type { MissionTemplate } from '@/game/missions';
import type { HealthDay, MoneySnapshot } from '@/engine';
import type { StatKey } from '@/hud/palette';

export const STAT_KEYS: StatKey[] = ['health', 'money', 'skills', 'reputation'];

// ─── Goals ──────────────────────────────────────────────────────────────────

/** A measurable target, e.g. 185 → 175 lb, or 0 → 2,000 $. */
export type Goal = {
  id: string;
  title: string;
  stat: StatKey;
  unit: string;
  start: number;
  target: number;
  /** YYYY-MM-DD, optional. */
  deadline?: string;
  createdOn: string;
  /** Readings over time, oldest first. The last one is the current value. */
  checkIns: { date: string; value: number }[];
  /** Title of the Story this goal created, if any; milestones tick its chapters. */
  storyTitle?: string;
  /** Title of the routine mission this goal created, if any. */
  routineTitle?: string;
  completedOn?: string;
};

/** Milestones a goal's Story is split into, as fractions of the way to the target. */
export const MILESTONES = [0.25, 0.5, 0.75, 1] as const;

export const currentValue = (g: Goal) => g.checkIns.at(-1)?.value ?? g.start;

/** 0–1 of the way from start to target. Works for goals that go down (weight) and up (savings). */
export function goalProgress(g: Goal, value = currentValue(g)): number {
  const span = g.target - g.start;
  if (span === 0) return 1;
  return Math.max(0, Math.min(1, (value - g.start) / span));
}

const round = (n: number) => Math.round(n * 10) / 10;
export const fmtNum = (n: number) => round(n).toLocaleString('en-US');

/** Chapter titles for a goal's Story: one per milestone, with the value to reach. */
export function milestoneChapters(g: Pick<Goal, 'start' | 'target' | 'unit'>): string[] {
  return MILESTONES.map((f) => {
    const v = g.start + (g.target - g.start) * f;
    const unit = g.unit ? ` ${g.unit}` : '';
    return f === 1 ? `Hit the target: ${fmtNum(v)}${unit}` : `${Math.round(f * 100)}% there: ${fmtNum(v)}${unit}`;
  });
}

/** How many milestones the value has reached (0–4). */
export const milestonesReached = (g: Goal, value = currentValue(g)) => MILESTONES.filter((f) => goalProgress(g, value) >= f - 1e-9).length;

export type Pace = { label: string; status: 'done' | 'ahead' | 'on' | 'behind' | 'none' };

/** Where you are against a straight line from start (created) to target (deadline). */
export function goalPace(g: Goal, today: string): Pace {
  const p = goalProgress(g);
  if (p >= 1) return { label: 'Target hit', status: 'done' };
  if (!g.deadline) return { label: `${Math.round(p * 100)}% there`, status: 'none' };
  const total = daysBetween(g.createdOn, g.deadline);
  const left = daysBetween(today, g.deadline);
  if (left < 0) return { label: 'Past the deadline', status: 'behind' };
  const expected = total <= 0 ? 1 : Math.min(1, daysBetween(g.createdOn, today) / total);
  const days = `${left} day${left === 1 ? '' : 's'} left`;
  if (p >= expected + 0.05) return { label: `Ahead of pace · ${days}`, status: 'ahead' };
  if (p >= expected - 0.05) return { label: `On pace · ${days}`, status: 'on' };
  return { label: `Behind pace · ${days}`, status: 'behind' };
}

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

// ─── Habits ─────────────────────────────────────────────────────────────────

export type HabitMetric = 'sleep' | 'workout' | 'steps' | 'water' | 'drinks' | 'spending' | 'custom';

export type MetricInfo = {
  label: string;
  unit: string;
  stat: StatKey;
  /** Higher is better (atLeast) or lower is better (atMost). */
  dir: 'atLeast' | 'atMost';
  target: number;
  /** Health log field it writes, so the Health stat moves too. */
  health?: (v: number) => Omit<HealthDay, 'date'>;
};

export const METRICS: Record<HabitMetric, MetricInfo> = {
  sleep: { label: 'Sleep', unit: 'hours', stat: 'health', dir: 'atLeast', target: 7, health: (v) => ({ sleepHours: v }) },
  workout: { label: 'Workout', unit: 'minutes', stat: 'health', dir: 'atLeast', target: 30, health: (v) => ({ activeMinutes: v }) },
  steps: { label: 'Steps', unit: 'steps', stat: 'health', dir: 'atLeast', target: 8000, health: (v) => ({ steps: v }) },
  water: { label: 'Water', unit: 'glasses', stat: 'health', dir: 'atLeast', target: 8, health: (v) => ({ waterMl: v * 250 }) },
  drinks: { label: 'Alcohol', unit: 'drinks', stat: 'health', dir: 'atMost', target: 1, health: (v) => ({ alcoholDrinks: v }) },
  spending: { label: 'Spending', unit: '$', stat: 'money', dir: 'atMost', target: 50 },
  custom: { label: 'Your own', unit: 'done', stat: 'skills', dir: 'atLeast', target: 1 },
};

export type Habit = {
  id: string;
  title: string;
  metric: HabitMetric;
  stat: StatKey;
  target: number;
  dir: 'atLeast' | 'atMost';
  xp: number;
  createdOn: string;
  /** Logged value per day. */
  log: Record<string, number>;
};

export const HABIT_XP = 20;

export const habitMet = (h: Pick<Habit, 'dir' | 'target'>, v: number | undefined) =>
  v !== undefined && (h.dir === 'atLeast' ? v >= h.target : v <= h.target);

/** Days in a row the habit was met, ending today (or yesterday if today isn't logged yet). */
export function habitStreak(h: Habit, today: string): { current: number; best: number } {
  let day = habitMet(h, h.log[today]) ? today : addDays(today, -1);
  let current = 0;
  while (habitMet(h, h.log[day])) {
    current++;
    day = addDays(day, -1);
  }
  let best = 0;
  let run = 0;
  let prev = '';
  for (const d of Object.keys(h.log).sort()) {
    if (!habitMet(h, h.log[d])) {
      run = 0;
    } else {
      run = prev && addDays(prev, 1) === d && run > 0 ? run + 1 : 1;
    }
    prev = d;
    best = Math.max(best, run);
  }
  return { current, best: Math.max(best, current) };
}

/** Share of the last `days` days (today included) the habit was met, counting only days since it was created. */
export function habitHitRate(h: Habit, today: string, days: number, end = today): { hit: number; of: number } {
  let hit = 0;
  let of = 0;
  for (let i = 0; i < days; i++) {
    const d = addDays(end, -i);
    if (d < h.createdOn || d > today) continue;
    of++;
    if (habitMet(h, h.log[d])) hit++;
  }
  return { hit, of };
}

// ─── Finance ────────────────────────────────────────────────────────────────

export type Budget = { id: string; category: string; monthly: number };
export type Expense = { id: string; date: string; amount: number; category: string; note?: string };
export type SavingsGoal = { id: string; name: string; target: number; deposits: { date: string; amount: number }[]; completedOn?: string };

export const saved = (s: SavingsGoal) => s.deposits.reduce((a, d) => a + d.amount, 0);

export const monthOf = (date: string) => date.slice(0, 7);

export function spentIn(expenses: Expense[], from: string, to: string, category?: string): number {
  return expenses
    .filter((e) => e.date >= from && e.date <= to && (category === undefined || e.category.toLowerCase() === category.toLowerCase()))
    .reduce((a, e) => a + e.amount, 0);
}

/** Spending this calendar month per budget, and whether it's within the limit so far. */
export function budgetStatus(budgets: Budget[], expenses: Expense[], today: string) {
  const from = `${monthOf(today)}-01`;
  return budgets.map((b) => {
    const spent = spentIn(expenses, from, today, b.category);
    return { budget: b, spent, left: b.monthly - spent, kept: spent <= b.monthly };
  });
}

/**
 * What Finance tells the Money stat. Only fields we have data for are set,
 * so it never wipes numbers logged elsewhere.
 */
export function moneyFeed(f: { budgets: Budget[]; expenses: Expense[] }, today: string): Partial<MoneySnapshot> {
  const out: Partial<MoneySnapshot> = {};
  if (f.expenses.length) out.spending30 = Math.round(spentIn(f.expenses, addDays(today, -29), today));
  if (f.budgets.length) {
    const s = budgetStatus(f.budgets, f.expenses, today);
    out.budgetsTotal = s.length;
    out.budgetsKept = s.filter((x) => x.kept).length;
  }
  return out;
}

// ─── Reviews ────────────────────────────────────────────────────────────────

export type Period = 'week' | 'month';

/** Inclusive date range for this week (Mon–Sun) or this month, plus the one before it. */
export function periodRange(period: Period, today: string, back = 0): { from: string; to: string; label: string } {
  if (period === 'week') {
    const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; // Mon = 0
    const from = addDays(today, -dow - 7 * back);
    const to = addDays(from, 6);
    return { from, to, label: back === 0 ? 'This week' : back === 1 ? 'Last week' : `${back} weeks ago` };
  }
  const [y, m] = today.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 - back, 1));
  const from = d.toISOString().slice(0, 10);
  const to = addDays(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)).toISOString().slice(0, 10), -1);
  return { from, to, label: d.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' }) };
}

export type StatTrend = { stat: StatKey; xp: number; prev: number; change: number | null; daily: number[] };

export type Review = {
  label: string;
  from: string;
  to: string;
  stats: StatTrend[];
  totalXp: number;
  prevXp: number;
  missions: { done: number; missed: number };
  habits: { title: string; hit: number; of: number }[];
  goals: { title: string; moved: number; progress: number; unit: string }[];
  spent: number;
  prevSpent: number;
};

/** XP earned per stat per day, from missions (incl. habits) and Story chapters. */
function xpByDay(state: GameState, from: string, to: string): Record<StatKey, Record<string, number>> {
  const out = Object.fromEntries(STAT_KEYS.map((k) => [k, {}])) as Record<StatKey, Record<string, number>>;
  const add = (stat: StatKey, date: string, xp: number) => {
    if (date < from || date > to) return;
    out[stat][date] = (out[stat][date] ?? 0) + xp;
  };
  for (const m of state.missions) if (m.status === 'completed') add(m.stat, m.acceptedOn, m.earnedXp ?? m.xp);
  for (const s of state.stories) for (const c of s.chapters) if (c.doneOn) add(c.stat ?? s.stat, c.doneOn, c.xp ?? 0);
  return out;
}

export function buildReview(
  period: Period,
  today: string,
  game: GameState,
  g: { goals: Goal[]; habits: Habit[]; expenses: Expense[] },
): Review {
  const cur = periodRange(period, today);
  const prev = periodRange(period, today, 1);
  const curXp = xpByDay(game, cur.from, cur.to);
  const prevXp = xpByDay(game, prev.from, prev.to);
  const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);
  const days = daysBetween(cur.from, cur.to) + 1;

  const stats = STAT_KEYS.map((stat) => {
    const xp = sum(curXp[stat]);
    const p = sum(prevXp[stat]);
    const daily = Array.from({ length: days }, (_, i) => curXp[stat][addDays(cur.from, i)] ?? 0);
    return { stat, xp, prev: p, change: p > 0 ? (xp - p) / p : null, daily };
  });

  const inCur = (d: string) => d >= cur.from && d <= cur.to;
  const missions = { done: 0, missed: 0 };
  for (const m of game.missions) {
    if (!inCur(m.acceptedOn) || m.id.startsWith('habit:') || m.id.startsWith('fin:')) continue;
    if (m.status === 'completed') missions.done++;
    else if (m.status === 'failed') missions.missed++;
  }

  const end = today < cur.to ? today : cur.to;
  const habits = g.habits.map((h) => ({ title: h.title, ...habitHitRate(h, today, daysBetween(cur.from, end) + 1, end) }));

  const goals = g.goals.map((goal) => {
    const before = [...goal.checkIns].reverse().find((c) => c.date < cur.from)?.value ?? goal.start;
    const now = [...goal.checkIns].reverse().find((c) => c.date <= cur.to)?.value ?? goal.start;
    return { title: goal.title, moved: round(now - before), progress: goalProgress(goal, now), unit: goal.unit };
  });

  return {
    label: cur.label,
    from: cur.from,
    to: cur.to,
    stats,
    totalXp: stats.reduce((a, s) => a + s.xp, 0),
    prevXp: stats.reduce((a, s) => a + s.prev, 0),
    missions,
    habits,
    goals,
    spent: spentIn(g.expenses, cur.from, cur.to),
    prevSpent: spentIn(g.expenses, prev.from, prev.to),
  };
}

// ─── XP ─────────────────────────────────────────────────────────────────────

/**
 * Pays XP through the normal mission flow (so it lands in Today's stats, the stat bars and rank):
 * an optional mission that is accepted and completed at once. Once per id per day.
 */
export function awardActions(state: { missions: { id: string; acceptedOn: string; status: string }[] }, today: string, m: MissionTemplate): Action[] {
  if (state.missions.some((x) => x.id === m.id && x.acceptedOn === today && x.status === 'completed')) return [];
  return [
    { type: 'acceptMission', date: today, mission: m, optional: true },
    { type: 'completeMission', date: today, id: m.id },
  ];
}

/** Finance feeds the Money stat (spending, budgets kept). Mount once, on the Goals screen. */
