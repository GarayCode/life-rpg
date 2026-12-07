/**
 * Address → coordinates with OpenStreetMap's Nominatim. Its usage policy allows light use only
 * (at most 1 request a second, results cached), which fits one person's daily appointments.
 * A public release should switch to a paid geocoder.
 */
export type LatLng = { lat: number; lng: number };

const CACHE_KEY = 'life-rpg/geocode/v1';
const MIN_GAP_MS = 1100;

type Cache = Record<string, LatLng | null>;

export type GeocoderDeps = {
  fetch: typeof fetch;
  storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  now: () => number;
  sleep: (ms: number) => Promise<void>;
};

const defaultDeps = (): GeocoderDeps => ({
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

export function createGeocoder(deps: GeocoderDeps = defaultDeps()) {
  let cache: Cache = {};
  try {
    cache = JSON.parse(deps.storage?.getItem(CACHE_KEY) ?? '{}') ?? {};
  } catch {}
  let last = 0;
  let queue: Promise<unknown> = Promise.resolve();

  const persist = () => {
    try {
      deps.storage?.setItem(CACHE_KEY, JSON.stringify(cache));
    } catch {}
  };

  async function lookup(q: string): Promise<LatLng | null> {
    const wait = last + MIN_GAP_MS - deps.now();
    if (wait > 0) await deps.sleep(wait);
    last = deps.now();
    const params = new URLSearchParams({ q, format: 'jsonv2', limit: '1' });
    const res = await deps.fetch(`https://nominatim.openstreetmap.org/search?${params}`, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`Geocoder error ${res.status}`);
    const hits = (await res.json()) as { lat: string; lon: string }[];
    return hits.length ? { lat: Number(hits[0].lat), lng: Number(hits[0].lon) } : null;
  }

  /** Cached, one-at-a-time geocode. Resolves null when the place can't be found. */
  function geocode(query: string): Promise<LatLng | null> {
    const key = normalise(query);
    if (!isPlace(query)) return Promise.resolve(null);
    if (key in cache) return Promise.resolve(cache[key]);
    const job = queue.then(async () => {
      if (key in cache) return cache[key];
      const hit = await lookup(query);
      cache[key] = hit;
      persist();
      return hit;
    });
    queue = job.catch(() => undefined);
    return job;
  }

  return { geocode };
}
