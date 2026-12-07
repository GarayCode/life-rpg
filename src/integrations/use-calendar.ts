import { useSyncExternalStore } from 'react';

import { localToday } from '@/data/dates';
import type { Action } from '@/data/state';

import { googleAuthSupported, requestCalendarToken, revokeCalendarToken } from './google-auth';
import { CalendarAuthError, eventsToHustles, fetchDayEvents } from './google-calendar';

export const GOOGLE_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '';

type CalendarState = { token: string | null; expiresAt: number; syncing: boolean; error: string | null; lastSync: string | null; count: number };

let state: CalendarState = { token: null, expiresAt: 0, syncing: false, error: null, lastSync: null, count: 0 };
const listeners = new Set<() => void>();
const set = (patch: Partial<CalendarState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

const hasToken = () => !!state.token && Date.now() < state.expiresAt;

async function ensureToken(interactive: boolean): Promise<string> {
  if (hasToken()) return state.token as string;
  const { token, expiresAt } = await requestCalendarToken(GOOGLE_CLIENT_ID, interactive);
  set({ token, expiresAt });
  return token;
}

/** Pulls today's appointments into Today's hustles. Call from a button press so Google's popup isn't blocked. */
export async function syncCalendar(dispatch: (a: Action) => void, interactive = false) {
  if (state.syncing) return;
  set({ syncing: true, error: null });
  try {
    const date = localToday();
    let token = await ensureToken(interactive);
    let events;
    try {
      events = await fetchDayEvents(token, date);
    } catch (e) {
      if (!(e instanceof CalendarAuthError)) throw e;
      set({ token: null, expiresAt: 0 });
      token = await ensureToken(true);
      events = await fetchDayEvents(token, date);
    }
    const hustles = eventsToHustles(events);
    dispatch({ type: 'importCalendar', date, hustles });
    set({ syncing: false, lastSync: new Date().toISOString(), count: hustles.length });
  } catch (e) {
    set({ syncing: false, error: e instanceof Error ? e.message : String(e) });
  }
}

export function disconnectCalendar() {
  if (state.token) revokeCalendarToken(state.token);
  set({ token: null, expiresAt: 0, lastSync: null, count: 0, error: null });
}

export function useCalendar() {
  const s = useSyncExternalStore(subscribe, () => state, () => state);
  return {
    ...s,
    supported: googleAuthSupported,
    configured: !!GOOGLE_CLIENT_ID,
    connected: !!s.token && Date.now() < s.expiresAt,
  };
}
