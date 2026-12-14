/**
 * Address → coordinates with OpenStreetMap's Nominatim. Its usage policy allows light use only
 * (at most 1 request a second, results cached), which fits one person's daily appointments.
 * A public release should switch to a paid geocoder.
 */
export type LatLng = { lat: number; lng: number };

const CACHE_KEY = 'life-rpg/geocode/v2';
/** Misses are retried after a day, in case the lookup service or the address improves. */
const MISS_TTL_MS = 86_400_000;
const MIN_GAP_MS = 1100;

type Cache = Record<string, LatLng | { miss: number }>;
/** `name: null` means the spot has no name; retried after a day like a geocode miss. */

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

/**
 * Calendar locations often lead with a venue name ("Joe's Steakhouse, 60 E Grand Ave, Chicago, IL 60611, USA"),
 * which OpenStreetMap search can't match as a whole. Try the full text, then the street address part,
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

  async function throttle() {
    const wait = last + MIN_GAP_MS - deps.now();
    if (wait > 0) await deps.sleep(wait);
    last = deps.now();
  }

  async function lookup(q: string): Promise<LatLng | null> {
    await throttle();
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
    const cached = () => {
      const c = cache[key];
      if (!c) return undefined;
      if ('miss' in c) return deps.now() - c.miss < MISS_TTL_MS ? null : undefined;
      return c;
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
      cache[key] = hit ?? { miss: deps.now() };
      persist();
      return hit;
    });
    queue = job.catch(() => undefined);
    return job;
  }

  /** Short label for a place: the venue named in the text, else the street address. No network call. */
  function placeName(query: string, _at?: LatLng): Promise<string> {
    return Promise.resolve(venueFromText(query) ?? shortAddress(query));
  }

  return { geocode, placeName };
}
