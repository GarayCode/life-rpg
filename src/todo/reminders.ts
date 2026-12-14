import * as Notifications from 'expo-notifications';

import type { Mission } from '@/game/missions';

import { planReminders } from './reminder-plan';

export type ReminderPermission = 'granted' | 'denied' | 'default' | 'unsupported';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

export async function reminderPermission(): Promise<ReminderPermission> {
  const p = await Notifications.getPermissionsAsync();
  return p.granted ? 'granted' : p.canAskAgain ? 'default' : 'denied';
}

export async function requestReminderPermission(): Promise<ReminderPermission> {
  const p = await Notifications.requestPermissionsAsync();
  return p.granted ? 'granted' : p.canAskAgain ? 'default' : 'denied';
}

let queue: Promise<void> = Promise.resolve();

/** Replaces the app's scheduled reminders with the current plan. Calls run one at a time. */
export function syncReminders(missions: Mission[], today: string): void {
  queue = queue
    .then(async () => {
      const plan = planReminders(missions, today, new Date());
      await Notifications.cancelAllScheduledNotificationsAsync();
      if (!plan.length) return;
      let perm = await reminderPermission();
      if (perm === 'default') perm = await requestReminderPermission();
      if (perm !== 'granted') return;
      for (const r of plan) {
        await Notifications.scheduleNotificationAsync({
          identifier: r.id,
          content: { title: r.title, body: r.body },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at },
        });
      }
    })
    .catch(() => {});
}
