/**
 * Vice City night palette: an original style in the spirit of GTA VI's look (deep purple-navy land,
 * teal water, pale lavender highways, magenta route). Not taken from the game; tune freely.
 */
export const CITY = {
  land: '#1A1830',
  water: '#0E5A6B',
  park: '#163A35',
  building: '#24213F',
  minorRoad: '#38345A',
  majorRoad: '#5C5585',
  highway: '#A79BD0',
  rail: '#3E3960',
  boundary: '#4A4470',
  label: '#C8C1E6',
  labelHalo: '#110F22',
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
