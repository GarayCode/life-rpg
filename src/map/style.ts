import { HUD } from '@/hud/palette';

/** Free OpenStreetMap vector tiles, no key needed. We restyle them into our own night-city look. */
export const BASE_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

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

type Layer = { id: string; type: string; paint?: Record<string, unknown>; layout?: Record<string, unknown>; 'source-layer'?: string };
type Style = { layers: Layer[] } & Record<string, unknown>;

function roadColor(id: string) {
  if (/motorway|highway|trunk/.test(id)) return CITY.highway;
  if (/primary|secondary|major/.test(id)) return CITY.majorRoad;
  return CITY.minorRoad;
}

/** Recolours every layer of the base style; keeps its geometry, fonts and zoom rules. */
export function nightCity(style: Style): Style {
  const layers = style.layers
    .filter((l) => !/poi|housenumber|aeroway|ferry/.test(l.id))
    .map((l): Layer => {
      const id = l.id;
      const src = l['source-layer'] ?? '';
      const paint = { ...(l.paint ?? {}) };
      switch (l.type) {
        case 'background':
          paint['background-color'] = CITY.land;
          break;
        case 'fill':
          delete paint['fill-pattern'];
          paint['fill-color'] = /water/.test(id + src)
            ? CITY.water
            : /park|wood|grass|landcover|forest/.test(id + src)
              ? CITY.park
              : /building/.test(id + src)
                ? CITY.building
                : CITY.land;
          paint['fill-outline-color'] = paint['fill-color'];
          break;
        case 'fill-extrusion':
          paint['fill-extrusion-color'] = CITY.building;
          break;
        case 'line':
          delete paint['line-pattern'];
          paint['line-color'] = /water|river|stream|canal/.test(id + src)
            ? CITY.water
            : /rail/.test(id)
              ? CITY.rail
              : /boundary|admin/.test(id + src)
                ? CITY.boundary
                : roadColor(id);
          break;
        case 'symbol':
          paint['text-color'] = CITY.label;
          paint['text-halo-color'] = CITY.labelHalo;
          paint['text-halo-width'] = 1.2;
          if ('icon-color' in paint) paint['icon-color'] = CITY.label;
          break;
      }
      return { ...l, paint };
    });
  return { ...style, layers };
}
