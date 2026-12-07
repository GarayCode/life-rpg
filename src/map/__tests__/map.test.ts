import { describe, expect, it, vi } from 'vitest';

import { INITIAL_STATE, reducer } from '@/data/state';
import { HUSTLES } from '@/game/missions';

import { createGeocoder, isPlace } from '../geocode';
import { directionsUrl, mapItems } from '../items';
import { CITY, nightCity } from '../style';

const D = '2026-12-07';

function fakeDeps(hits: Record<string, { lat: string; lon: string }[]>) {
  const store: Record<string, string> = {};
  let t = 0;
  const fetch = vi.fn(async (url: string) => {
    const q = new URL(url).searchParams.get('q') as string;
    return { ok: true, json: async () => hits[q] ?? [] } as Response;
  });
  return {
    fetch: fetch as unknown as typeof globalThis.fetch,
    storage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v) },
    now: () => t,
    sleep: async (ms: number) => void (t += ms),
    calls: fetch,
    clock: () => t,
  };
}

describe('geocoder', () => {
  it('caches results, including misses, and spaces requests 1.1 s apart', async () => {
    const deps = fakeDeps({ 'Wrigley Field, Chicago': [{ lat: '41.948', lon: '-87.655' }] });
    const g = createGeocoder(deps);
    const [a, b] = await Promise.all([g.geocode('Wrigley Field, Chicago'), g.geocode('Nowhere Land 999')]);
    expect(a).toEqual({ lat: 41.948, lng: -87.655 });
    expect(b).toBeNull();
    expect(deps.clock()).toBeGreaterThanOrEqual(1100);
    await g.geocode('  wrigley field,   CHICAGO ');
    await g.geocode('Nowhere Land 999');
    expect(deps.calls).toHaveBeenCalledTimes(2);
    // a fresh geocoder reads the saved cache
    expect(await createGeocoder(deps).geocode('Wrigley Field, Chicago')).toEqual({ lat: 41.948, lng: -87.655 });
    expect(deps.calls).toHaveBeenCalledTimes(2);
  });
  it('skips online meetings', () => {
    expect(isPlace('https://zoom.us/j/123')).toBe(false);
    expect(isPlace('Google Meet')).toBe(false);
    expect(isPlace('1600 Amphitheatre Pkwy')).toBe(true);
  });
});

describe('mapItems', () => {
  it("lists today's hustles that have a place, appointments in time order", () => {
    let s = reducer(INITIAL_STATE, {
      type: 'importCalendar',
      date: D,
      hustles: [
        { ...HUSTLES[0], id: 'cal:2', startsAt: '2026-12-07T18:00:00Z', location: 'Gym, Main St' },
        { ...HUSTLES[0], id: 'cal:1', startsAt: '2026-12-07T09:00:00Z', location: 'Dentist, Oak Ave' },
        { ...HUSTLES[0], id: 'cal:3', startsAt: '2026-12-07T12:00:00Z' },
      ],
    });
    s = reducer(s, { type: 'acceptMission', date: D, mission: { ...HUSTLES[1], id: 'custom:a', location: 'Farmers market' } });
    expect(mapItems(s, D).map((i) => i.id)).toEqual(['cal:1', 'cal:2', 'custom:a']);
    s = reducer(s, { type: 'acceptMission', date: D, mission: { ...HUSTLES[2], id: 'custom:z', location: 'https://zoom.us/j/1' } });
    expect(mapItems(s, D)).toHaveLength(3);
    expect(mapItems(s, '2026-12-08')).toEqual([]);
  });
  it('builds a directions link', () => {
    expect(directionsUrl('1 Main St, Chicago')).toBe('https://www.google.com/maps/dir/?api=1&destination=1%20Main%20St%2C%20Chicago');
  });
});

describe('nightCity', () => {
  it('recolours layers and drops points of interest', () => {
    const out = nightCity({
      layers: [
        { id: 'background', type: 'background', paint: { 'background-color': '#fff' } },
        { id: 'water', type: 'fill', 'source-layer': 'water', paint: {} },
        { id: 'highway_motorway', type: 'line', paint: {} },
        { id: 'poi_label', type: 'symbol' },
      ],
    });
    expect(out.layers.map((l) => l.id)).toEqual(['background', 'water', 'highway_motorway']);
    expect(out.layers[0].paint?.['background-color']).toBe(CITY.land);
    expect(out.layers[1].paint?.['fill-color']).toBe(CITY.water);
    expect(out.layers[2].paint?.['line-color']).toBe(CITY.highway);
  });
});
