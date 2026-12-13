import { useSyncExternalStore } from 'react';

import { localToday } from '@/data/dates';
import type { Action } from '@/data/state';

import { googleAuthSupported, requestCalendarToken, revokeCalendarToken } from './google-auth';
import { CalendarAuthError, deleteEvent, eventsToHustles, fetchDayEvents, patchEvent, type EventPatch } from './google-calendar';

export const GOOGLE_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '';

type CalendarState = {
  token: string | null;
  expiresAt: number;
  /** True once the user has granted access in this browser; drives automatic syncing. */
  linked: boolean;
  syncing: boolean;
  error: string | null;
  lastSync: string | null;
  count: number;
};

/**
 * Web only: the short-lived (about 1 h) token is kept so reloads don't need Google again.
 * v2: the edit scope; read-only grants from v1 need one more Connect tap.
 */
const STORAGE_KEY = 'life-rpg/google-calendar-v2';
const storage: Storage | null = typeof localStorage === 'undefined' ? null : localStorage;

function load(): Pick<CalendarState, 'token' | 'expiresAt' | 'linked'> {
  try {
    const saved = JSON.parse(storage?.getItem(STORAGE_KEY) ?? 'null');
    if (saved && typeof saved.linked === 'boolean') return { token: saved.token ?? null, expiresAt: saved.expiresAt ?? 0, linked: saved.linked };
  } catch {}
  return { token: null, expiresAt: 0, linked: false };
}

function save() {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify({ token: state.token, expiresAt: state.expiresAt, linked: state.linked }));
  } catch {}
}

let state: CalendarState = { ...load(), syncing: false, error: null, lastSync: null, count: 0 };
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
  set({ token, expiresAt, linked: true });
  save();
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
      token = await ensureToken(interactive);
      events = await fetchDayEvents(token, date);
    }
    const hustles = eventsToHustles(events);
    dispatch({ type: 'importCalendar', date, hustles });
    set({ syncing: false, lastSync: new Date().toISOString(), count: hustles.length });
  } catch (e) {
    set({ syncing: false, error: e instanceof Error ? e.message : String(e) });
  }
}

/** Runs a write against Google, renewing the token once if it was refused. */
async function withToken(run: (token: string) => Promise<void>) {
  try {
    await run(await ensureToken(false));
  } catch (e) {
    if (!(e instanceof CalendarAuthError)) throw e;
    set({ token: null, expiresAt: 0 });
    await run(await ensureToken(true));
  }
}

const eventId = (missionId: string) => missionId.replace(/^cal:/, '');

/** Saves an edit to a calendar mission back to Google Calendar, then re-syncs. Throws with a readable message on failure. */
export async function updateCalendarMission(dispatch: (a: Action) => void, missionId: string, patch: EventPatch) {
  await withToken((t) => patchEvent(t, eventId(missionId), patch));
  await syncCalendar(dispatch, false);
}

/** Deletes a calendar mission's event from Google Calendar and removes it from today's list. */
export async function deleteCalendarMission(dispatch: (a: Action) => void, missionId: string) {
  await withToken((t) => deleteEvent(t, eventId(missionId)));
  dispatch({ type: 'dismissHustle', date: localToday(), id: missionId });
}

export function disconnectCalendar() {
  if (state.token) revokeCalendarToken(state.token);
  set({ token: null, expiresAt: 0, linked: false, lastSync: null, count: 0, error: null });
  save();
}

export const AUTO_SYNC_MINUTES = 15;

/**
 * Keeps Today's hustles in step with the calendar once the user has connected:
 * syncs on open, every 15 minutes, and when the tab comes back into view. When the hour-long token has
 * run out, the next tap or click anywhere in the app quietly renews it (browsers only allow Google's
 * sign-in window after a user action) and syncs.
 */
export function startAutoSync(dispatch: (a: Action) => void): () => void {
  if (!googleAuthSupported || !GOOGLE_CLIENT_ID || typeof document === 'undefined') return () => {};
  let waitingForTap = false;

  const onTap = () => {
    waitingForTap = false;
    document.removeEventListener('pointerdown', onTap, true);
    if (state.linked) syncCalendar(dispatch, false);
  };

  const tick = () => {
    if (!state.linked || state.syncing) return;
    // A failed or expired attempt waits for the next tap, which lets Google renew access without being blocked.
    if (hasToken() && !state.error) syncCalendar(dispatch, false);
    else if (!waitingForTap) {
      waitingForTap = true;
      document.addEventListener('pointerdown', onTap, true);
    }
  };

  const onVisible = () => document.visibilityState === 'visible' && tick();
  tick();
  const timer = setInterval(tick, AUTO_SYNC_MINUTES * 60_000);
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisible);
    document.removeEventListener('pointerdown', onTap, true);
  };
}

export function useCalendar() {
  const s = useSyncExternalStore(subscribe, () => state, () => state);
  return {
    ...s,
    supported: googleAuthSupported,
    configured: !!GOOGLE_CLIENT_ID,
    connected: s.linked,
  };
}
