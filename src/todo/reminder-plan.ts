import { addDays } from '@/data/dates';
import type { Mission } from '@/game/missions';

import { formatHM } from './quick-add';

export type PlannedReminder = { id: string; at: Date; title: string; body: string };

const HORIZON_DAYS = 7;

/** Local Date for a YYYY-MM-DD day and HH:MM time. */
export function localDateTime(date: string, hm: string): Date {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, m] = hm.split(':').map(Number);
  return new Date(y, mo - 1, d, h, m);
}

/** Reminders to have scheduled right now: active missions with a due time and a reminder, in the next week. */
export function planReminders(missions: Mission[], today: string, now: Date): PlannedReminder[] {
  const last = addDays(today, HORIZON_DAYS);
  return missions
    .filter((m) => m.status === 'active' && m.dueTime && (m.remindBefore ?? -1) >= 0 && m.acceptedOn >= today && m.acceptedOn <= last)
    .map((m) => {
      const due = localDateTime(m.acceptedOn, m.dueTime!);
      const at = new Date(due.getTime() - m.remindBefore! * 60_000);
      const lead = m.remindBefore ? (m.remindBefore >= 60 && m.remindBefore % 60 === 0 ? `in ${m.remindBefore / 60} h` : `in ${m.remindBefore} min`) : 'now';
      return {
        id: `mission:${m.id}@${m.acceptedOn}`,
        at,
        title: m.title,
        body: `Due ${lead} · ${formatHM(m.dueTime!)} · ${m.xp} XP`,
      };
    })
    .filter((r) => r.at.getTime() > now.getTime());
}
