import type { Mission } from '@/game/missions';

import { planReminders } from './reminder-plan';

export type ReminderPermission = 'granted' | 'denied' | 'default' | 'unsupported';

const supported = () => typeof window !== 'undefined' && 'Notification' in window;

export async function reminderPermission(): Promise<ReminderPermission> {
  return supported() ? (Notification.permission as ReminderPermission) : 'unsupported';
}

/** Browsers only ask from a tap, so call this from a button press. */
export async function requestReminderPermission(): Promise<ReminderPermission> {
  if (!supported()) return 'unsupported';
  return (await Notification.requestPermission()) as ReminderPermission;
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();

/** Browser reminders fire while the app is open in a tab. */
export function syncReminders(missions: Mission[], today: string): void {
  timers.forEach((t) => clearTimeout(t));
  timers.clear();
  if (!supported()) return;
  const now = Date.now();
  for (const r of planReminders(missions, today, new Date(now))) {
    const wait = r.at.getTime() - now;
    if (wait > 2 ** 31 - 1) continue;
    timers.set(
      r.id,
      setTimeout(() => {
        timers.delete(r.id);
        if (Notification.permission === 'granted') new Notification(r.title, { body: r.body, tag: r.id });
      }, wait),
    );
  }
}
