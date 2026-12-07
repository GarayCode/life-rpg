import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useReducer, useRef, type Dispatch, type ReactNode } from 'react';

import { localToday } from './dates';
import { expireMissions, INITIAL_STATE, reducer, type Action, type GameState } from './state';
import { computeStats, type Stats } from './stats';

const STORAGE_KEY = 'life-rpg/state/v1';

type Store = { state: GameState; stats: Stats; today: string; dispatch: Dispatch<Action> };

const StoreContext = createContext<Store | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, INITIAL_STATE);
  const ready = useRef(false);
  const today = localToday();

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw) dispatch({ type: 'hydrate', state: expireMissions(JSON.parse(raw) as GameState, today) });
      })
      .catch(() => {})
      .finally(() => {
        ready.current = true;
      });
  }, [today]);

  useEffect(() => {
    if (ready.current) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {});
  }, [state]);

  const stats = useMemo(() => computeStats(state, today), [state, today]);
  const value = useMemo(() => ({ state, stats, today, dispatch }), [state, stats, today]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useGame(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useGame must be used inside GameProvider');
  return store;
}
