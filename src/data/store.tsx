import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useReducer, useRef, useState, type Dispatch, type ReactNode } from 'react';

import { startAutoSync } from '@/integrations/use-calendar';

import { computeDaily, type DailyStats } from './daily';
import { localToday } from './dates';
import { expireMissions, INITIAL_STATE, reducer, type Action, type GameState } from './state';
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
        if (raw) dispatch({ type: 'hydrate', state: expireMissions(JSON.parse(raw) as GameState, today) });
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
