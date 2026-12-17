import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useReducer, useRef, useState, type Dispatch, type ReactNode } from 'react';

import { startAutoSync } from '@/integrations/use-calendar';
import { syncReminders } from '@/todo/reminders';

import { computeDaily, type DailyStats } from './daily';
import { localToday } from './dates';
import { INITIAL_STATE, reducer, rollover, type Action, type GameState } from './state';
import { computeStats, type Stats } from './stats';

const STORAGE_KEY = 'life-rpg/state/v1';

type Store = { state: GameState; stats: Stats; daily: DailyStats; today: string; dispatch: Dispatch<Action> };

const StoreContext = createContext<Store | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, INITIAL_STATE);
  const ready = useRef(false);
  const [hydrated, setHydrated] = useState(false);
  const [today, setToday] = useState(localToday);

  // Roll the day over at local midnight: daily stats reset, and the reload below expires yesterday's missions.
  useEffect(() => {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const t = setTimeout(() => setToday(localToday()), midnight.getTime() - now.getTime() + 1000);
    return () => clearTimeout(t);
  }, [today]);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw) dispatch({ type: 'hydrate', state: rollover({ ...INITIAL_STATE, ...(JSON.parse(raw) as GameState) }, today) });
      })
      .catch(() => {})
      .finally(() => {
        ready.current = true;
        setHydrated(true);
      });
  }, [today]);

  useEffect(() => {
    if (ready.current) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {});
  }, [state]);

  // A new day while the app is open: carry over unfinished to-dos and put today's routines on the board.
  useEffect(() => {
    if (hydrated) dispatch({ type: 'rollover', date: today });
  }, [hydrated, today]);

  // Keep reminder notifications in step with today's missions.
  useEffect(() => {
    if (hydrated) syncReminders(state.missions, today);
  }, [hydrated, state.missions, today]);

  // Start calendar auto-sync only after saved state has loaded, so imports aren't overwritten.
  useEffect(() => (hydrated ? startAutoSync(dispatch) : undefined), [hydrated]);

  const stats = useMemo(() => computeStats(state, today), [state, today]);
  const daily = useMemo(() => computeDaily(state, today), [state, today]);
  const value = useMemo(() => ({ state, stats, daily, today, dispatch }), [state, stats, daily, today]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useGame(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useGame must be used inside GameProvider');
  return store;
}
