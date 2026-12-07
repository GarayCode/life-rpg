import { T } from '@/hud/ui';

import type { CityMapProps } from './city-map.types';

/** Native builds get the map with the phone build; the web app has it now. */
export function CityMap(_props: CityMapProps) {
  return <T muted>The map is available in the web app for now. It comes to the phone app with the phone build.</T>;
}
