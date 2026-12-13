/// <reference types="google.maps" />

import { GOOGLE_MAPS_KEY, loadGoogleMaps } from './google-maps';

/**
 * Address → coordinates with Google's geocoder (the Geocoding API on the same key as the map).
 * Results are cached on the device, so each address is looked up once.
 */
export type LatLng = { lat: number; lng: number };

/** v3: lookups moved from OpenStreetMap to Google, so older misses get another try. */
const CACHE_KEY = 'life-rpg/geocode/v3';
/** Misses are retried after a day, in case the lookup service or the address improves. */
const MISS_TTL_MS = 86_400_000;
/** Spaces lookups a little, well inside Google's per-second limit. */
const MIN_GAP_MS = 200;
/** Place names still come from OpenStreetMap's Nominatim, which allows one request a second. */
const NAME_GAP_MS = 1100;

/** Google's terms allow keeping looked-up coordinates for up to 30 days, so hits are refreshed after that. */
const HIT_TTL_MS = 30 * 86_400_000;

type Cache = Record<string, (LatLng & { at?: number }) | { miss: number }>;
const NAME_CACHE_KEY = 'life-rpg/place-names/v1';
/** `name: null` means the spot has no name; retried after a day like a geocode miss. */
type NameCache = Record<string, { name: string | null; at: number }>;

export type GeocoderDeps = {
  /** One lookup: the best match for the text, or null. */
  search: (q: string) => Promise<LatLng | null>;
  /** For place names (OpenStreetMap reverse lookup). */
  fetch: typeof fetch;
  storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
};

/** Google geocode through the Maps JavaScript API. ZERO_RESULTS is a miss; other failures throw so they aren't cached. */
async function googleSearch(q: string): Promise<LatLng | null> {
  if (!GOOGLE_MAPS_KEY) throw new Error('no Google Maps API key set');
  const g = await loadGoogleMaps(GOOGLE_MAPS_KEY);
  try {
    const { results } = await new g.Geocoder().geocode({ address: q });
    const at = results[0]?.geometry.location;
    return at ? { lat: at.lat(), lng: at.lng() } : null;
  } catch (e) {
    if ((e as { code?: string }).code === 'ZERO_RESULTS') return null;
    throw e;
  }
}

const defaultDeps = (): GeocoderDeps => ({
  search: googleSearch,
  fetch: (...a) => fetch(...a),
  storage: typeof localStorage === 'undefined' ? null : localStorage,
  now: () => Date.now(),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
});

export const normalise = (q: string) => q.trim().replace(/\s+/g, ' ').toLowerCase();

/** Online meeting links aren't places. */
export function isPlace(q: string): boolean {
  const s = q.trim();
  if (s.length < 3) return false;
  return !/^(https?:\/\/|zoom|google meet|microsoft teams|teams meeting|meet\.google|online|virtual|phone|call)/i.test(s);
}

/**
 * Calendar locations often lead with a venue name ("Joe's Steakhouse, 60 E Grand Ave, Chicago, IL 60611, USA"),
 * which a geocoder may not match as a whole. Try the full text, then the street address part,
 * then without the country and postcode, then the venue name with the city.
 */
const UNIT = /\s*(#\s*[\w-]+|\b(suite|ste|unit|apt|apartment|floor|fl|room|rm|bldg|building)\b\.?\s*#?\s*[\w-]+)\s*$/i;

/** "700 Old Hickory Blvd #204" → "700 Old Hickory Blvd"; a segment that is only "Suite 5" disappears. */
const dropUnit = (p: string) => p.replace(UNIT, '').trim();

export function candidates(q: string): string[] {
  const raw = q.split(',').map((p) => p.trim()).filter(Boolean);
  const parts = raw.map(dropUnit).filter(Boolean);
  const out = [q.trim(), parts.join(', ')];
  const street = parts.findIndex((p) => /^\d+[a-z]?\s+\S/i.test(p));
  if (street > 0) out.push(parts.slice(street).join(', '));
  const base = street > 0 ? parts.slice(street) : parts;
  const trimmed = base
    .filter((p) => !/^(usa|united states( of america)?|us|canada)$/i.test(p))
    .map((p) => p.replace(/\s+\d{5}(-\d{4})?$|\s+[A-Z]\d[A-Z]\s?\d[A-Z]\d$/i, '').trim());
  out.push(trimmed.join(', '));
  if (parts.length >= 3 && street > 0) out.push([parts[0], ...trimmed.slice(-2)].join(', '));
  return [...new Set(out.filter((c) => c.length >= 3))];
}

/**
 * The venue named in the location text itself, if any: "Joe's Steakhouse, 60 E Grand Ave, …" → "Joe's Steakhouse",
 * "Wrigley Field, Chicago" → "Wrigley Field". Undefined when the text leads with a street address.
 */
export function venueFromText(q: string): string | undefined {
  const parts = q.split(',').map((p) => dropUnit(p.trim())).filter(Boolean);
  if (!parts.length) return undefined;
  const street = parts.findIndex((p) => /^\d+[a-z]?\s+\S/i.test(p));
  if (street === 0) return undefined;
  return street > 0 ? parts.slice(0, street).join(', ') : parts[0];
}

/** "700 Old Hickory Blvd #204, Brentwood, TN 37027" → "700 Old Hickory Blvd". */
export function shortAddress(q: string): string {
  const parts = q.split(',').map((p) => p.trim()).filter(Boolean);
  const street = parts.find((p) => /^\d+[a-z]?\s+\S/i.test(p));
  return dropUnit(street ?? parts[0] ?? q.trim()) || q.trim();
}

export function createGeocoder(deps: GeocoderDeps = defaultDeps()) {
  let cache: Cache = {};
  let names: NameCache = {};
  try {
    cache = JSON.parse(deps.storage?.getItem(CACHE_KEY) ?? '{}') ?? {};
  } catch {}
  try {
    names = JSON.parse(deps.storage?.getItem(NAME_CACHE_KEY) ?? '{}') ?? {};
  } catch {}
  let last = 0;
  let queue: Promise<unknown> = Promise.resolve();

  const persist = () => {
    try {
      deps.storage?.setItem(CACHE_KEY, JSON.stringify(cache));
    } catch {}
  };

  const persistNames = () => {
    try {
      deps.storage?.setItem(NAME_CACHE_KEY, JSON.stringify(names));
    } catch {}
  };

  async function throttle(gap = MIN_GAP_MS) {
    const wait = last + gap - deps.now();
    if (wait > 0) await deps.sleep(wait);
    last = deps.now();
  }

  async function lookup(q: string): Promise<LatLng | null> {
    await throttle();
    return deps.search(q);
  }

  /** Cached, one-at-a-time geocode. Resolves null when the place can't be found. */
  function geocode(query: string): Promise<LatLng | null> {
    const key = normalise(query);
    if (!isPlace(query)) return Promise.resolve(null);
    const cached = () => {
      const c = cache[key];
      if (!c) return undefined;
      if ('miss' in c) return deps.now() - c.miss < MISS_TTL_MS ? null : undefined;
      // Older entries have no timestamp: refresh them too.
      return c.at !== undefined && deps.now() - c.at < HIT_TTL_MS ? { lat: c.lat, lng: c.lng } : undefined;
    };
    const now = cached();
    if (now !== undefined) return Promise.resolve(now);
    const job = queue.then(async () => {
      const again = cached();
      if (again !== undefined) return again;
      let hit: LatLng | null = null;
      for (const c of candidates(query)) {
        hit = await lookup(c);
        if (hit) break;
      }
      cache[key] = hit ? { ...hit, at: deps.now() } : { miss: deps.now() };
      persist();
      return hit;
    });
    queue = job.catch(() => undefined);
    return job;
  }

  /** Name of the building or business at a point (OpenStreetMap reverse lookup), or null when it has none. */
  async function reverseName(at: LatLng): Promise<string | null> {
    await throttle(NAME_GAP_MS);
    const params = new URLSearchParams({ lat: String(at.lat), lon: String(at.lng), format: 'jsonv2', zoom: '18' });
    const res = await deps.fetch(`https://nominatim.openstreetmap.org/reverse?${params}`, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`Geocoder error ${res.status}`);
    const hit = (await res.json()) as { name?: string | null };
    const name = hit.name?.trim();
    return name ? name : null;
  }

  /**
   * Short label for a place: the venue named in the text, else the name of the business at that spot,
   * else the street address. Name lookups keep to 1 request a second and are cached.
   */
  function placeName(query: string, at: LatLng): Promise<string> {
    const fromText = venueFromText(query);
    if (fromText) return Promise.resolve(fromText);
    const fallback = shortAddress(query);
    const key = normalise(query);
    const cached = () => {
      const c = names[key];
      if (!c) return undefined;
      if (c.name !== null) return c.name;
      return deps.now() - c.at < MISS_TTL_MS ? fallback : undefined;
    };
    const now = cached();
    if (now !== undefined) return Promise.resolve(now);
    const job = queue.then(async () => {
      const again = cached();
      if (again !== undefined) return again;
      const name = await reverseName(at).catch(() => null);
      names[key] = { name, at: deps.now() };
      persistNames();
      return name ?? fallback;
    });
    queue = job.catch(() => undefined);
    return job;
  }

  return { geocode, placeName };
}
