import type { LatLng } from './geocode';
import type { MapItem } from './items';

export type PlacedItem = MapItem & { at: LatLng };

export type CityMapProps = {
  items: PlacedItem[];
  me: LatLng | null;
  /** Item to fly to and open. */
  focusId: string | null;
};
