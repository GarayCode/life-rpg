/// <reference types="google.maps" />

import type { LatLng } from './geocode';
import { GOOGLE_MAPS_KEY, loadGoogleMaps } from './google-maps';
import type { Matrix } from './route-plan';

/**
 * Drive times and road lines from Google's Routes API, through the Maps JavaScript API on the same key as the map.
 * TRAFFIC_UNAWARE keeps it on the basic (Essentials) tier: typical road speeds, no live traffic.
 */
async function routesLib() {
  if (!GOOGLE_MAPS_KEY) throw new Error('no Google Maps API key set');
  const g = await loadGoogleMaps(GOOGLE_MAPS_KEY);
  return (await g.importLibrary('routes')) as google.maps.RoutesLibrary;
}

/** Unreachable pairs: treat them as very far so the planner avoids them. */
const FAR = 1e7;

export async function driveMatrix(pts: LatLng[]): Promise<Matrix> {
  if (pts.length < 2) return { seconds: [[0]], meters: [[0]] };
  const { RouteMatrix } = await routesLib();
  const { matrix } = await RouteMatrix.computeRouteMatrix({
    origins: pts,
    destinations: pts,
    travelMode: 'DRIVING',
    routingPreference: 'TRAFFIC_UNAWARE',
    fields: ['durationMillis', 'distanceMeters', 'condition'],
  });
  const seconds = pts.map(() => pts.map(() => FAR));
  const meters = pts.map(() => pts.map(() => FAR));
  matrix.rows.forEach((row, i) =>
    row.items.forEach((item, j) => {
      if (i === j) {
        seconds[i][j] = 0;
        meters[i][j] = 0;
      } else if (item.condition === 'ROUTE_EXISTS' && item.durationMillis != null) {
        seconds[i][j] = item.durationMillis / 1000;
        meters[i][j] = item.distanceMeters ?? FAR;
      }
    }),
  );
  return { seconds, meters };
}

/** Road geometry through the points in order, as [lng, lat] pairs. */
export async function routeLine(pts: LatLng[]): Promise<[number, number][]> {
  if (pts.length < 2) return [];
  const { Route } = await routesLib();
  const { routes } = await Route.computeRoutes({
    origin: pts[0],
    destination: pts[pts.length - 1],
    intermediates: pts.slice(1, -1).map((location) => ({ location })),
    travelMode: 'DRIVING',
    routingPreference: 'TRAFFIC_UNAWARE',
    fields: ['path'],
  });
  const path = routes?.[0]?.path;
  if (!path?.length) throw new Error('No route found');
  return path.map((p) => [p.lng, p.lat]);
}

/** Google Maps turn-by-turn for the whole route (origin optional: Google then uses the phone's location). */
export function googleMapsRoute(stops: string[], origin?: LatLng): string {
  const p = new URLSearchParams({ api: '1', travelmode: 'driving', destination: stops[stops.length - 1] });
  if (origin) p.set('origin', `${origin.lat},${origin.lng}`);
  if (stops.length > 1) p.set('waypoints', stops.slice(0, -1).join('|'));
  return `https://www.google.com/maps/dir/?${p}`;
}
