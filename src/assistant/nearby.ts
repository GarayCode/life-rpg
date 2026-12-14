import type { LatLng } from '@/map/geocode';

/** How close counts as "near", in metres. */
export const NEAR_METRES = 300;

/** Great-circle distance in metres. */
export function distanceM(a: LatLng, b: LatLng): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export type Place = { key: string; title: string; place: string; at: LatLng };

/** Places within range that haven't been announced yet, closest first. */
export function placesNearby(here: LatLng, places: Place[], announced: ReadonlySet<string>, radius = NEAR_METRES): (Place & { metres: number })[] {
  return places
    .filter((p) => !announced.has(p.key))
    .map((p) => ({ ...p, metres: Math.round(distanceM(here, p.at)) }))
    .filter((p) => p.metres <= radius)
    .sort((a, b) => a.metres - b.metres);
}
