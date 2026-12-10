import 'maplibre-gl/dist/maplibre-gl.css';

import maplibregl from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';

import { HEADER_FONT, HUD } from '@/hud/palette';
import { formatTime } from '@/integrations/google-calendar';

import type { CityMapProps, PlacedItem } from './city-map.types';
import { directionsUrl } from './items';
import { BASE_STYLE_URL, CITY, nightCity } from './style';

const US_CENTER: [number, number] = [-96, 38.5];

/**
 * Marker built with DOM APIs only (no HTML strings), so event titles can't inject markup.
 * The dot is the anchor; the time and place tag floats to its right without shifting the pin.
 */
function markerEl(item: PlacedItem): HTMLElement {
  const color = HUD[item.stat];
  const el = document.createElement('div');
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', [item.title, item.startsAt ? `at ${formatTime(item.startsAt)}` : null, item.place ? `· ${item.place}` : null].filter(Boolean).join(' '));
  Object.assign(el.style, { position: 'relative', width: '18px', height: '18px', cursor: 'pointer', opacity: item.done ? '0.5' : '1' });
  const dot = document.createElement('div');
  Object.assign(dot.style, {
    position: 'absolute',
    inset: '0',
    borderRadius: '50%',
    background: color,
    border: `3px solid ${HUD.bg}`,
    boxShadow: `0 0 0 2px ${color}, 0 0 14px ${color}`,
  });
  el.append(dot);
  if (item.startsAt || item.stopNo || item.place) {
    const tag = document.createElement('div');
    if (item.stopNo) {
      const no = document.createElement('span');
      no.textContent = String(item.stopNo);
      Object.assign(no.style, {
        display: 'inline-block',
        minWidth: '16px',
        marginRight: item.startsAt || item.place ? '6px' : '0',
        padding: '0 4px',
        borderRadius: '8px',
        background: color,
        color: HUD.bg,
        textAlign: 'center',
      });
      tag.append(no);
    }
    if (item.startsAt) tag.append(document.createTextNode(formatTime(item.startsAt)));
    if (item.place) {
      const place = document.createElement('span');
      place.textContent = item.startsAt ? ` · ${item.place}` : item.place;
      Object.assign(place.style, {
        display: 'inline-block',
        maxWidth: '200px',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        verticalAlign: 'bottom',
        whiteSpace: 'pre',
      });
      tag.append(place);
    }
    Object.assign(tag.style, {
      position: 'absolute',
      left: '24px',
      top: '50%',
      transform: 'translateY(-50%)',
      whiteSpace: 'nowrap',
      padding: '2px 7px',
      borderRadius: '6px',
      background: 'rgba(11,13,18,0.88)',
      border: `1px solid ${color}`,
      color: HUD.text,
      font: `15px ${HEADER_FONT}, system-ui, sans-serif`,
      letterSpacing: '0.5px',
      textDecoration: item.done ? 'line-through' : 'none',
      pointerEvents: 'none',
    });
    el.append(tag);
  }
  return el;
}

function popupEl(item: PlacedItem): HTMLElement {
  const box = document.createElement('div');
  Object.assign(box.style, { color: HUD.text, font: '500 13px system-ui, sans-serif', minWidth: '180px' });
  const title = document.createElement('div');
  title.textContent = item.title;
  Object.assign(title.style, { fontFamily: HEADER_FONT, fontSize: '17px', letterSpacing: '0.5px', marginBottom: '4px' });
  const meta = document.createElement('div');
  meta.textContent = [item.startsAt ? formatTime(item.startsAt) : null, item.source === 'calendar' ? 'Calendar' : 'Hustle', item.done ? 'Done' : null]
    .filter(Boolean)
    .join(' · ');
  meta.style.color = HUD[item.stat];
  const where = document.createElement('div');
  where.textContent = item.location;
  Object.assign(where.style, { color: HUD.muted, margin: '4px 0 8px' });
  const link = document.createElement('a');
  link.href = directionsUrl(item.location);
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'Directions →';
  Object.assign(link.style, { color: HUD.pink, fontWeight: '700', textDecoration: 'none' });
  box.append(title, meta, where, link);
  return box;
}

function homeEl(): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', 'Home');
  Object.assign(el.style, { position: 'relative', width: '22px', height: '22px' });
  const icon = document.createElement('div');
  icon.textContent = '⌂';
  Object.assign(icon.style, {
    position: 'absolute',
    inset: '0',
    display: 'grid',
    placeItems: 'center',
    borderRadius: '6px',
    background: HUD.text,
    color: HUD.bg,
    font: '700 16px system-ui, sans-serif',
    boxShadow: `0 0 12px ${HUD.text}`,
  });
  const tag = document.createElement('div');
  tag.textContent = 'HOME';
  Object.assign(tag.style, {
    position: 'absolute',
    left: '28px',
    top: '50%',
    transform: 'translateY(-50%)',
    padding: '2px 7px',
    borderRadius: '6px',
    background: 'rgba(11,13,18,0.88)',
    border: `1px solid ${HUD.text}`,
    color: HUD.text,
    font: `15px ${HEADER_FONT}, system-ui, sans-serif`,
    letterSpacing: '0.5px',
    pointerEvents: 'none',
  });
  el.append(icon, tag);
  return el;
}

function meEl(): HTMLElement {
  const el = document.createElement('div');
  el.setAttribute('aria-label', 'You are here');
  Object.assign(el.style, {
    width: '0',
    height: '0',
    borderLeft: '9px solid transparent',
    borderRight: '9px solid transparent',
    borderBottom: `18px solid ${HUD.text}`,
    filter: `drop-shadow(0 0 6px ${HUD.text})`,
  });
  return el;
}

const EMPTY_LINE = { type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: [] as [number, number][] } };

export function CityMap({ items, me, home, focusId, routeLine }: CityMapProps) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const markers = useRef<Map<string, maplibregl.Marker>>(new Map());
  const meMarker = useRef<maplibregl.Marker | null>(null);
  const homeMarker = useRef<maplibregl.Marker | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(BASE_STYLE_URL)
      .then((r) => {
        if (!r.ok) throw new Error(`Map style ${r.status}`);
        return r.json();
      })
      .then((style) => {
        if (cancelled || !box.current) return;
        const m = new maplibregl.Map({
          container: box.current,
          style: nightCity(style) as unknown as maplibregl.StyleSpecification,
          center: US_CENTER,
          zoom: 3,
          attributionControl: { compact: true },
        });
        m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
        m.on('load', () => {
          // Route drawn under the pins: a soft glow plus a bright core line.
          m.addSource('route', { type: 'geojson', data: EMPTY_LINE });
          m.addLayer({ id: 'route-glow', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': HUD.pink, 'line-width': 12, 'line-opacity': 0.25, 'line-blur': 6 } });
          m.addLayer({ id: 'route-core', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': HUD.pink, 'line-width': 3.5 } });
          setReady(true);
        });
        map.current = m;
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  // Sync markers and frame them.
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const keep = new Set(items.map((i) => i.id));
    for (const [id, mk] of markers.current) {
      if (!keep.has(id)) {
        mk.remove();
        markers.current.delete(id);
      }
    }
    for (const item of items) {
      markers.current.get(item.id)?.remove();
      const mk = new maplibregl.Marker({ element: markerEl(item) })
        .setLngLat([item.at.lng, item.at.lat])
        .setPopup(new maplibregl.Popup({ offset: 14, closeButton: false, className: 'life-rpg-popup' }).setDOMContent(popupEl(item)))
        .addTo(m);
      markers.current.set(item.id, mk);
    }
    meMarker.current?.remove();
    meMarker.current = me ? new maplibregl.Marker({ element: meEl() }).setLngLat([me.lng, me.lat]).addTo(m) : null;

    homeMarker.current?.remove();
    homeMarker.current = home ? new maplibregl.Marker({ element: homeEl() }).setLngLat([home.lng, home.lat]).addTo(m) : null;

    const points = [...items.map((i) => i.at), ...(me ? [me] : []), ...(home ? [home] : [])];
    if (points.length === 1) m.flyTo({ center: [points[0].lng, points[0].lat], zoom: 14 });
    else if (points.length > 1) {
      const b = new maplibregl.LngLatBounds();
      points.forEach((p) => b.extend([p.lng, p.lat]));
      m.fitBounds(b, { padding: 60, maxZoom: 15 });
    }
  }, [items, me, home, ready]);

  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const src = m.getSource('route') as maplibregl.GeoJSONSource | undefined;
    src?.setData({ ...EMPTY_LINE, geometry: { type: 'LineString', coordinates: routeLine } });
  }, [routeLine, ready]);

  useEffect(() => {
    const m = map.current;
    const mk = focusId ? markers.current.get(focusId) : undefined;
    if (!m || !mk) return;
    m.flyTo({ center: mk.getLngLat(), zoom: Math.max(m.getZoom(), 14) });
    if (!mk.getPopup()?.isOpen()) mk.togglePopup();
  }, [focusId, ready]);

  return (
    <div style={{ position: 'relative', height: '62vh', minHeight: 360, borderRadius: 12, overflow: 'hidden', border: `1px solid ${HUD.panelEdge}`, background: CITY.land }}>
      <style>{`.life-rpg-popup .maplibregl-popup-content{background:${HUD.panel};border:1px solid ${HUD.panelEdge};border-radius:10px;padding:12px}.life-rpg-popup .maplibregl-popup-tip{display:none}.maplibregl-ctrl-group{background:${HUD.panel};border:1px solid ${HUD.panelEdge}}.maplibregl-ctrl-group button+button{border-top:1px solid ${HUD.panelEdge}}.maplibregl-ctrl-icon{filter:invert(1)}.maplibregl-ctrl-attrib{background:rgba(11,13,18,.7)!important;color:${HUD.muted}}.maplibregl-ctrl-attrib a{color:${HUD.muted}}`}</style>
      <div ref={box} style={{ position: 'absolute', inset: 0 }} />
      {error ? (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: HUD.muted, font: '14px system-ui' }}>
          Couldn't load the map ({error}).
        </div>
      ) : null}
    </div>
  );
}
