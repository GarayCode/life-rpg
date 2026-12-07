import type { LatLng } from './geocode';
import type { Matrix } from './route-plan';

/**
 * OpenStreetMap routing through the public OSRM demo server: free, no key, typical road speeds
 * (no live traffic), meant for light use. Swap the base URL for a hosted router before a public release.
 */
export const OSRM_BASE = 'https://router.project-osrm.org';

const coordList = (pts: LatLng[]) => pts.map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`).join(';');

export async function driveMatrix(pts: LatLng[], f: typeof fetch = fetch): Promise<Matrix> {
  if (pts.length < 2) return { seconds: [[0]], meters: [[0]] };
  const res = await f(`${OSRM_BASE}/table/v1/driving/${coordList(pts)}?annotations=duration,distance`);
  if (!res.ok) throw new Error(`Routing error ${res.status}`);
  const body = (await res.json()) as { code: string; durations: (number | null)[][]; distances: (number | null)[][] };
  if (body.code !== 'Ok') throw new Error(`Routing error ${body.code}`);
  // Unreachable pairs come back null: treat them as very far so the planner avoids them.
  const fix = (rows: (number | null)[][]) => rows.map((r) => r.map((v) => (v === null ? 1e7 : v)));
  return { seconds: fix(body.durations), meters: fix(body.distances) };
}

/** Road geometry through the points in order, as [lng, lat] pairs. */
export async function routeLine(pts: LatLng[], f: typeof fetch = fetch): Promise<[number, number][]> {
  if (pts.length < 2) return [];
  const res = await f(`${OSRM_BASE}/route/v1/driving/${coordList(pts)}?overview=full&geometries=geojson`);
  if (!res.ok) throw new Error(`Routing error ${res.status}`);
  const body = (await res.json()) as { code: string; routes: { geometry: { coordinates: [number, number][] } }[] };
  if (body.code !== 'Ok' || !body.routes.length) throw new Error(`Routing error ${body.code}`);
  return body.routes[0].geometry.coordinates;
}

/** Google Maps turn-by-turn for the whole route (origin optional: Google then uses the phone's location). */
export function googleMapsRoute(stops: string[], origin?: LatLng): string {
  const p = new URLSearchParams({ api: '1', travelmode: 'driving', destination: stops[stops.length - 1] });
  if (origin) p.set('origin', `${origin.lat},${origin.lng}`);
  if (stops.length > 1) p.set('waypoints', stops.slice(0, -1).join('|'));
  return `https://www.google.com/maps/dir/?${p}`;
}
