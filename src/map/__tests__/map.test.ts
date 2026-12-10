import { describe, expect, it, vi } from 'vitest';

import { INITIAL_STATE, reducer } from '@/data/state';
import { HUSTLES } from '@/game/missions';

import { candidates, createGeocoder, isPlace, shortAddress, venueFromText } from '../geocode';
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

describe('candidates', () => {
  it('peels a venue name, country and postcode off a calendar location', () => {
    expect(candidates("Joe's Steakhouse, 60 E Grand Ave, Chicago, IL 60611, USA")).toEqual([
      "Joe's Steakhouse, 60 E Grand Ave, Chicago, IL 60611, USA",
      '60 E Grand Ave, Chicago, IL 60611, USA',
      '60 E Grand Ave, Chicago, IL',
      "Joe's Steakhouse, Chicago, IL",
    ]);
  });
  it('drops suite and unit numbers', () => {
    expect(candidates('700 Old Hickory Blvd #204, Brentwood, TN 37027')).toEqual([
      '700 Old Hickory Blvd #204, Brentwood, TN 37027',
      '700 Old Hickory Blvd, Brentwood, TN 37027',
      '700 Old Hickory Blvd, Brentwood, TN',
    ]);
    expect(candidates('1 Main St, Suite 300, Austin, TX')).toContain('1 Main St, Austin, TX');
  });
  it('tries venue + city when there is no street number', () => {
    expect(candidates('Girl & the Goat, Chicago, IL, USA')).toEqual(['Girl & the Goat, Chicago, IL, USA', 'Girl & the Goat, Chicago, IL']);
  });
  it('falls back through candidates until one hits', async () => {
    const deps = fakeDeps({ '60 E Grand Ave, Chicago, IL 60611, USA': [{ lat: '41.89', lon: '-87.62' }] });
    const g = createGeocoder(deps);
    expect(await g.geocode("Joe's Steakhouse, 60 E Grand Ave, Chicago, IL 60611, USA")).toEqual({ lat: 41.89, lng: -87.62 });
    expect(deps.calls).toHaveBeenCalledTimes(2);
  });
  it('retries a miss after a day', async () => {
    const deps = fakeDeps({});
    const g = createGeocoder(deps);
    await g.geocode('Somewhere odd');
    const n = deps.calls.mock.calls.length;
    await g.geocode('Somewhere odd');
    expect(deps.calls.mock.calls.length).toBe(n);
    await deps.sleep(86_400_001);
    await g.geocode('Somewhere odd');
    expect(deps.calls.mock.calls.length).toBeGreaterThan(n);
  });
});

describe('place names', () => {
  it('reads the venue from the location text', () => {
    expect(venueFromText("Joe's Steakhouse, 60 E Grand Ave, Chicago, IL 60611, USA")).toBe("Joe's Steakhouse");
    expect(venueFromText('Wrigley Field, Chicago')).toBe('Wrigley Field');
    expect(venueFromText('700 Old Hickory Blvd #204, Brentwood, TN 37027')).toBeUndefined();
    expect(shortAddress('700 Old Hickory Blvd #204, Brentwood, TN 37027')).toBe('700 Old Hickory Blvd');
  });
  it('looks up the business at a street address, falls back to the address, and caches', async () => {
    const store: Record<string, string> = {};
    let t = 0;
    const names: Record<string, string> = { '36.03': 'Brentwood Dental' };
    const fetch = vi.fn(async (url: string) => {
      const lat = new URL(url).searchParams.get('lat') as string;
      return { ok: true, json: async () => ({ name: names[lat] ?? '' }) } as Response;
    });
    const deps = {
      fetch: fetch as unknown as typeof globalThis.fetch,
      storage: { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v) },
      now: () => t,
      sleep: async (ms: number) => void (t += ms),
    };
    const g = createGeocoder(deps);
    expect(await g.placeName('700 Old Hickory Blvd #204, Brentwood, TN', { lat: 36.03, lng: -86.78 })).toBe('Brentwood Dental');
    expect(await g.placeName('12 Elm St, Austin, TX', { lat: 30.2, lng: -97.7 })).toBe('12 Elm St');
    expect(await g.placeName("Joe's Steakhouse, 60 E Grand Ave, Chicago", { lat: 41.89, lng: -87.62 })).toBe("Joe's Steakhouse");
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(await createGeocoder(deps).placeName('700 Old Hickory Blvd #204, Brentwood, TN', { lat: 36.03, lng: -86.78 })).toBe('Brentwood Dental');
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
