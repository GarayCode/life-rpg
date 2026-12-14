import { addDays } from '@/data/dates';
import type { DailyStats } from '@/data/daily';
import { isCarryable, type GameState } from '@/data/state';
import type { Mission } from '@/game/missions';
import type { StatKey } from '@/hud/palette';
import { googleMapsRoute } from '@/map/routes';
import { isPlace } from '@/map/geocode';
import { formatHM } from '@/todo/quick-add';
import { isScheduled } from '@/todo/recurrence';
import { describe, weatherTip, type Forecast } from '@/weather/weather';

export type AgendaItem = { id: string; title: string; stat: StatKey; xp: number; time?: string; focus?: boolean; place?: string; done: boolean };

const STATS: StatKey[] = ['health', 'money', 'skills', 'reputation'];
const PRIORITY_RANK = { high: 0, med: 1, low: 2 } as const;

/** Local HH:MM a mission happens at: a calendar start, else its due time. */
export function timeOf(m: Pick<Mission, 'startsAt' | 'dueTime'>): string | undefined {
  if (m.startsAt) {
    const d = new Date(m.startsAt);
    if (!Number.isNaN(d.getTime())) return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  return m.dueTime;
}

/** What's on today's board, finished or not. Expired, lapsed and failed missions are left out. */
export function todaysMissions(state: GameState, today: string): Mission[] {
  return state.missions.filter((m) => m.acceptedOn === today && (m.status === 'active' || m.status === 'completed'));
}

const placeOf = (state: GameState, m: Mission) => (m.location && isPlace(m.location) ? (state.locationFixes?.[m.location] ?? m.location) : undefined);

/** Timed missions in time order first, then Top 3 picks, then by priority. */
function order(a: Mission, b: Mission): number {
  const ta = timeOf(a) ?? '99';
  const tb = timeOf(b) ?? '99';
  return (
    ta.localeCompare(tb) ||
    Number(!!b.focus) - Number(!!a.focus) ||
    (a.priority ? PRIORITY_RANK[a.priority] : 3) - (b.priority ? PRIORITY_RANK[b.priority] : 3)
  );
}

const toItem = (state: GameState, m: Mission): AgendaItem => ({
  id: m.id,
  title: m.title,
  stat: m.stat,
  xp: m.xp,
  time: timeOf(m),
  focus: m.focus,
  place: placeOf(state, m),
  done: m.status === 'completed',
});

export function greeting(hour: number): string {
  return hour < 5 ? 'Late night' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

export type Briefing = {
  greeting: string;
  summary: string;
  agenda: AgendaItem[];
  /** Places to visit today, in time order. */
  stops: string[];
  routeUrl: string | null;
  weather: string | null;
  tip: string | null;
  xpOnBoard: number;
};

/** The morning briefing: today's missions, stops, weather and a route through the stops. */
export function morningBriefing(state: GameState, today: string, now: Date, forecast: Forecast | null): Briefing {
  const all = todaysMissions(state, today).sort(order);
  const open = all.filter((m) => m.status === 'active');
  const stops = [...new Set(open.map((m) => placeOf(state, m)).filter((p): p is string => !!p))];
  const focus = open.filter((m) => m.focus).length;
  const first = open.map(timeOf).filter(Boolean).sort()[0];
  const parts = [
    open.length ? `${open.length} mission${open.length === 1 ? '' : 's'} on the board` : 'Nothing on the board yet',
    focus ? `${focus} in your Top 3` : null,
    stops.length ? `${stops.length} stop${stops.length === 1 ? '' : 's'}` : null,
    first ? `first at ${formatHM(first)}` : null,
  ].filter(Boolean);
  const w = forecast ? describe(forecast.code, forecast.isDay) : null;
  return {
    greeting: greeting(now.getHours()),
    summary: `${parts.join(' · ')}.`,
    agenda: open.map((m) => toItem(state, m)),
    stops,
    routeUrl: stops.length ? googleMapsRoute(stops) : null,
    weather: forecast && w ? `${w.icon} ${w.label}, ${Math.round(forecast.temp)}° now · high ${Math.round(forecast.high)}°, low ${Math.round(forecast.low)}° · ${forecast.rainChance}% rain` : null,
    tip: forecast ? weatherTip(forecast, stops.length) || null : null,
    xpOnBoard: open.reduce((n, m) => n + m.xp, 0),
  };
}

export type Debrief = {
  done: AgendaItem[];
  left: AgendaItem[];
  xp: number;
  goalsHit: StatKey[];
  /** The stat with the least XP today, to steer tomorrow. */
  weakest: StatKey;
  /** Unfinished to-dos that will roll over to tomorrow. */
  carrying: string[];
  tomorrow: { routines: string[]; booked: AgendaItem[] };
  verdict: string;
};

/** The evening debrief: what got done, XP earned, and what tomorrow looks like. */
export function eveningDebrief(state: GameState, today: string, daily: DailyStats): Debrief {
  const all = todaysMissions(state, today).sort(order);
  const done = all.filter((m) => m.status === 'completed');
  const left = all.filter((m) => m.status === 'active');
  const xp = STATS.reduce((n, k) => n + daily[k].xp, 0) + daily.storyBonus;
  const goalsHit = STATS.filter((k) => daily[k].xp >= daily[k].goal);
  const weakest = [...STATS].sort((a, b) => daily[a].xp - daily[b].xp)[0];
  const tomorrow = addDays(today, 1);
  const carrying = (state.autoCarry ?? true) ? left.filter(isCarryable).map((m) => m.title) : [];
  const routines = (state.routines ?? []).filter((r) => isScheduled(r.rule, r.startsOn, tomorrow)).map((r) => r.title);
  const booked = state.missions.filter((m) => m.acceptedOn === tomorrow && m.status === 'active').sort(order).map((m) => toItem(state, m));
  const rate = all.length ? done.length / all.length : 0;
  const verdict = !all.length
    ? 'A quiet day. Add a mission or two for tomorrow.'
    : rate === 1
      ? 'Clean sweep. Every mission done.'
      : rate >= 0.6
        ? 'Solid day. Most of the board is cleared.'
        : done.length
          ? 'Some progress. Pick a Top 3 for tomorrow to stay on track.'
          : 'Nothing done yet. One quick mission still counts.';
  return { done: done.map((m) => toItem(state, m)), left: left.map((m) => toItem(state, m)), xp, goalsHit, weakest, carrying, tomorrow: { routines, booked }, verdict };
}

/** Which view to open with: the briefing until 5 PM, the debrief after. */
export const defaultView = (hour: number): 'morning' | 'evening' => (hour >= 17 || hour < 4 ? 'evening' : 'morning');
