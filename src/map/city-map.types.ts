import type { LatLng } from './geocode';
import type { MapItem } from './items';

/**
 * `stopNo` is the item's position in today's planned route, when there is one.
 * `place` is the business or venue name at the spot, else its street address.
 */
export type PlacedItem = MapItem & { at: LatLng; stopNo?: number; place?: string };

export type CityMapProps = {
  items: PlacedItem[];
  /** `heading` is degrees clockwise from north, when the browser knows it. */
  me: (LatLng & { heading?: number }) | null;
  home: LatLng | null;
  /** Item to fly to and open. */
  focusId: string | null;
  /** Planned route along the roads, as [lng, lat] pairs. */
  routeLine: [number, number][];
};
