import { useEffect, useMemo, useState } from 'react';

import type { PlacedItem } from './city-map.types';
import type { LatLng } from './geocode';
import { driveMatrix, routeLine } from './routes';
import { planDay, type Plan } from './route-plan';

export type RouteState = { plan: Plan | null; line: [number, number][]; loading: boolean; error: string | null };

/** Plans today's route over the not-yet-done stops, re-planning when stops or your location change. */
export function useRoute(items: PlacedItem[], me: LatLng | null): RouteState {
  const stops = useMemo(() => items.filter((i) => !i.done), [items]);
  const key = JSON.stringify([me, stops.map((s) => [s.id, s.at, s.startsAt, s.endsAt])]);
  const [state, setState] = useState<RouteState>({ plan: null, line: [], loading: false, error: null });

  useEffect(() => {
    if (stops.length + (me ? 1 : 0) < 2) {
      setState({ plan: stops.length ? { order: stops.map((s) => s.id), legs: [] } : null, line: [], loading: false, error: null });
      return;
    }
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    const timer = setTimeout(async () => {
      try {
        const pts = [...(me ? [me] : []), ...stops.map((s) => s.at)];
        const matrix = await driveMatrix(pts);
        const plan = planDay(
          stops.map((s) => ({
            id: s.id,
            startsAt: s.startsAt ? Date.parse(s.startsAt) : undefined,
            endsAt: s.endsAt ? Date.parse(s.endsAt) : undefined,
          })),
          matrix,
          !!me,
          Date.now(),
        );
        const byId = new Map(stops.map((s) => [s.id, s.at]));
        const ordered = [...(me ? [me] : []), ...plan.order.map((id) => byId.get(id) as LatLng)];
        const line = ordered.length >= 2 ? await routeLine(ordered) : [];
        if (live) setState({ plan, line, loading: false, error: null });
      } catch (e) {
        if (live) setState({ plan: null, line: [], loading: false, error: e instanceof Error ? e.message : String(e) });
      }
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return state;
}
