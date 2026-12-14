import { HUD } from '@/hud/palette';

export const CITY = {
  land: '#0E1118',
  water: '#0B2233',
  park: '#0F2119',
  building: '#1A1F2C',
  minorRoad: '#232A3A',
  majorRoad: '#3A4563',
  highway: '#5B6A94',
  rail: '#2A3042',
  boundary: '#3A3F4F',
  label: HUD.muted,
  labelHalo: HUD.bg,
} as const;

type Styler = Record<string, string | number>;
export type MapStyle = { featureType?: string; elementType?: string; stylers: Styler[] }[];

/**
 * Google Maps style in the same "night city" colours as before. Applied in code (no cloud Map ID),
 * so it only needs an API key. Businesses and transit icons stay hidden; our own markers are the points of interest.
 */
export const NIGHT_CITY: MapStyle = [
  { elementType: 'geometry', stylers: [{ color: CITY.land }] },
  { elementType: 'labels.text.fill', stylers: [{ color: CITY.label }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: CITY.labelHalo }, { weight: 2 }] },
  { elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative', elementType: 'geometry.stroke', stylers: [{ color: CITY.boundary }] },
  { featureType: 'landscape.man_made', elementType: 'geometry', stylers: [{ color: CITY.building }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', stylers: [{ visibility: 'on' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: CITY.park }] },
  { featureType: 'poi.park', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: CITY.minorRoad }] },
  { featureType: 'road', elementType: 'geometry.stroke', stylers: [{ visibility: 'off' }] },
  { featureType: 'road.arterial', elementType: 'geometry', stylers: [{ color: CITY.majorRoad }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: CITY.highway }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit.line', stylers: [{ visibility: 'on' }] },
  { featureType: 'transit.line', elementType: 'geometry', stylers: [{ color: CITY.rail }] },
  { featureType: 'transit.line', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: CITY.water }] },
  { featureType: 'water', elementType: 'labels.text.fill', stylers: [{ color: CITY.label }] },
];
