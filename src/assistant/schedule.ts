import type { Mission, Priority } from '@/game/missions';

import { timeOf } from './briefing';

/** Minutes after midnight. */
export type Block = { start: number; end: number };
export type Slotted = { id: string; title: string; dueTime: string; minutes: number };

export type ScheduleOptions = {
  /** Earliest start, minutes after midnight. Default 8:00. */
  dayStart?: number;
  /** Latest finish. Default 21:00. */
  dayEnd?: number;
  /** Gap kept free between things. Default 10 min. */
  buffer?: number;
};

const PRIORITY_RANK: Record<Priority, number> = { high: 0, med: 1, low: 2 };
/** Missions with a due time but no end are assumed to take this long. */
const TIMED_LENGTH = 30;

export const toMin = (hm: string) => {
  const [h, m] = hm.split(':').map(Number);
  return h * 60 + m;
};
export const toHM = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const roundUp = (min: number, step = 15) => Math.ceil(min / step) * step;

/** How long a mission likely takes: bigger XP and more checklist items mean longer, 15 to 90 minutes. */
export function estimateMinutes(m: Pick<Mission, 'xp' | 'subtasks' | 'title'>): number {
  const mins = /(\d+)\s*(?:min|mins|minutes)\b/i.exec(m.title);
  const hours = /(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/i.exec(m.title);
  if (mins || hours) return Math.max(15, Math.min(180, Math.round(mins ? Number(mins[1]) : Number(hours![1]) * 60)));
  const subs = m.subtasks?.length ?? 0;
  const base = m.xp >= 60 ? 60 : m.xp >= 35 ? 45 : 30;
  return Math.max(15, Math.min(90, base + subs * 10));
}

/** Busy time today: calendar appointments by their start and end, other timed missions as 30-minute blocks. */
export function busyBlocks(missions: Mission[]): Block[] {
  const out: Block[] = [];
  for (const m of missions) {
    const t = timeOf(m);
    if (!t) continue;
    const start = toMin(t);
    let end = start + TIMED_LENGTH;
    if (m.startsAt && m.endsAt) {
      const ms = Date.parse(m.endsAt) - Date.parse(m.startsAt);
      if (ms > 0) end = start + Math.round(ms / 60_000);
    }
    out.push({ start, end: Math.min(end, 24 * 60) });
  }
  return out.sort((a, b) => a.start - b.start);
}

/** Free gaps between `from` and `to`, with `buffer` minutes kept around each busy block. */
export function openSlots(busy: Block[], from: number, to: number, buffer = 10): Block[] {
  const slots: Block[] = [];
  let cursor = from;
  for (const b of [...busy].sort((x, y) => x.start - y.start)) {
    const gapEnd = b.start - buffer;
    if (gapEnd > cursor) slots.push({ start: cursor, end: Math.min(gapEnd, to) });
    cursor = Math.max(cursor, b.end + buffer);
    if (cursor >= to) break;
  }
  if (cursor < to) slots.push({ start: cursor, end: to });
  return slots.filter((s) => s.end - s.start >= 15);
}

/**
 * Smart scheduling: gives each untimed open mission today a start time in the next free gap that fits it.
 * Top 3 picks go first, then higher priority, then bigger XP. Missions that don't fit are left untimed.
 */
export function planDay(missions: Mission[], nowMin: number, opts: ScheduleOptions = {}): { placed: Slotted[]; unplaced: string[] } {
  const { dayStart = 8 * 60, dayEnd = 21 * 60, buffer = 10 } = opts;
  const open = missions.filter((m) => m.status === 'active');
  const todo = open
    .filter((m) => !timeOf(m))
    .sort(
      (a, b) =>
        Number(!!b.focus) - Number(!!a.focus) ||
        (a.priority ? PRIORITY_RANK[a.priority] : 3) - (b.priority ? PRIORITY_RANK[b.priority] : 3) ||
        b.xp - a.xp,
    );
  const from = roundUp(Math.max(dayStart, nowMin + 5));
  const slots = openSlots(busyBlocks(open), from, dayEnd, buffer);
  const placed: Slotted[] = [];
  const unplaced: string[] = [];
  for (const m of todo) {
    const minutes = estimateMinutes(m);
    const slot = slots.find((s) => s.end - s.start >= minutes);
    if (!slot) {
      unplaced.push(m.title);
      continue;
    }
    placed.push({ id: m.id, title: m.title, dueTime: toHM(slot.start), minutes });
    slot.start = roundUp(slot.start + minutes + buffer, 5);
  }
  return { placed: placed.sort((a, b) => a.dueTime.localeCompare(b.dueTime)), unplaced };
}
