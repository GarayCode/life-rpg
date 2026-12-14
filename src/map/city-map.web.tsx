/// <reference types="google.maps" />

import { useEffect, useRef, useState } from 'react';

import { Asset } from 'expo-asset';

import { HEADER_FONT, HUD } from '@/hud/palette';
import { formatTime } from '@/integrations/google-calendar';

import type { CityMapProps, PlacedItem } from './city-map.types';
import { directionsUrl } from './items';
import { GOOGLE_MAPS_KEY, loadGoogleMaps } from './google-maps';
import type { PlaceKind } from './place-kind';
import { CITY, NIGHT_CITY } from './style';

const icon = (mod: number) => Asset.fromModule(mod).uri;
const MY_LOCATION_ICON = icon(require('@/assets/images/my-location.png'));
const PLACE_ICONS: Record<PlaceKind, string> = {
  bar: icon(require('@/assets/images/places/bar.png')),
  food: icon(require('@/assets/images/places/food.png')),
  barber: icon(require('@/assets/images/places/barber.png')),
  car: icon(require('@/assets/images/places/car.png')),
  shopping: icon(require('@/assets/images/places/shopping.png')),
  bank: icon(require('@/assets/images/places/bank.png')),
  home: icon(require('@/assets/images/places/safe-house.png')),
};
const US_CENTER = { lat: 38.5, lng: -96 };

/**
 * Marker built with DOM APIs only (no HTML strings), so event titles can't inject markup.
 * The dot (or place icon) is the anchor; the time and place tag floats to its right without shifting the pin.
 */
const ICON_SIZE = 30;

/** Plain stat-coloured dot, for places without their own icon. */
function dotEl(color: string): HTMLElement {
  const dot = document.createElement('div');
  Object.assign(dot.style, {
    position: 'absolute',
    inset: '0',
    borderRadius: '50%',
    background: color,
    border: `3px solid ${HUD.bg}`,
    boxShadow: `0 0 0 2px ${color}, 0 0 14px ${color}`,
  });
  return dot;
}

/** Round place icon (bar, food, bank, …) with a glow in the given colour. */
function placeIcon(kind: PlaceKind, glow: string): HTMLElement {
  const img = document.createElement('img');
  img.src = PLACE_ICONS[kind];
  img.alt = '';
  img.draggable = false;
  Object.assign(img.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', borderRadius: '50%', boxShadow: `0 0 12px ${glow}` });
  return img;
}

function markerEl(item: PlacedItem): HTMLElement {
  const color = HUD[item.stat];
  const el = document.createElement('div');
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', [item.title, item.startsAt ? `at ${formatTime(item.startsAt)}` : null, item.place ? `· ${item.place}` : null].filter(Boolean).join(' '));
  const size = item.kind ? ICON_SIZE : 18;
  Object.assign(el.style, { position: 'relative', width: `${size}px`, height: `${size}px`, cursor: 'pointer', opacity: item.done ? '0.5' : '1' });
  el.append(item.kind ? placeIcon(item.kind, color) : dotEl(color));
  if (item.startsAt || item.stopNo || item.place) {
    const tag = document.createElement('div');
    tag.className = 'pin-tag';
    if (item.stopNo) {
      const no = document.createElement('span');
      no.className = 'pin-no';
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
    if (item.startsAt) {
      const time = document.createElement('span');
      time.textContent = formatTime(item.startsAt);
      tag.append(time);
    }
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
      left: `${size + 6}px`,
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
  Object.assign(el.style, { position: 'relative', width: `${ICON_SIZE}px`, height: `${ICON_SIZE}px` });
  const icon = placeIcon('home', HUD.text);
  const tag = document.createElement('div');
  tag.className = 'pin-tag';
  tag.textContent = 'HOME';
  Object.assign(tag.style, {
    position: 'absolute',
    left: `${ICON_SIZE + 6}px`,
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

/** Your position: the location badge, turned to your heading when the browser reports one. */
function meEl(heading?: number): HTMLElement {
  // The pin positions this box; only the image turns, so turning never moves it off your spot.
  const box = document.createElement('div');
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', 'You are here');
  Object.assign(box.style, { width: '34px', height: '34px', pointerEvents: 'none' });
  const img = document.createElement('img');
  img.src = MY_LOCATION_ICON;
  img.alt = '';
  img.draggable = false;
  Object.assign(img.style, {
    display: 'block',
    width: '100%',
    height: '100%',
    filter: `drop-shadow(0 0 6px ${HUD.text})`,
    transform: heading === undefined ? 'none' : `rotate(${heading}deg)`,
  });
  box.append(img);
  return box;
}

/**
 * Tag layout. `layoutTags` puts each tag on whichever side of its pin has room; when neither side is clear
 * of other pins and tags, the tag shrinks to its stop number (or hides). Tapping a pin still shows everything.
 */
const PIN_CSS = `
.pin-tag{box-sizing:border-box;overflow:hidden;text-overflow:ellipsis}
.pin-tag>span:not(.pin-no){display:inline!important;max-width:none!important}
[data-side=left]>.pin-tag{left:auto!important;right:calc(100% + 6px)}
.pin-collapsed>.pin-tag>:not(.pin-no){display:none!important}
.pin-collapsed>.pin-tag{font-size:0!important;padding:2px 3px!important}
.pin-collapsed>.pin-tag>.pin-no{font-size:15px;margin:0!important}
.pin-collapsed>.pin-tag:not(:has(.pin-no)),.pin-hidden>.pin-tag{display:none}
[data-side]{z-index:1}
[data-side]:hover,[data-side]:focus-within{z-index:3}
`;

const MAX_TAG = 220;
const MIN_TAG = 70;
const GAP = 6;

const overlaps = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** Places tags in order (earlier pins win), keeping them inside the map and off other pins and tags. */
function layoutTags(container: HTMLElement, pins: HTMLElement[]) {
  const frame = container.getBoundingClientRect();
  const taken = pins.map((el) => (el.firstElementChild ?? el).getBoundingClientRect());
  for (const el of pins) {
    const tag = el.querySelector<HTMLElement>(':scope > .pin-tag');
    if (!tag) continue;
    el.classList.remove('pin-collapsed', 'pin-hidden');
    const icon = el.getBoundingClientRect();
    const room = { right: frame.right - icon.right - GAP - 4, left: icon.left - frame.left - GAP - 4 };
    // Right side first when it has room for a full tag or more room than the left.
    const order: ('right' | 'left')[] = room.right >= MAX_TAG || room.right >= room.left ? ['right', 'left'] : ['left', 'right'];
    const sides = order.filter((side) => room[side] >= MIN_TAG);
    let placed = false;
    for (const side of sides) {
      el.dataset.side = side;
      tag.style.maxWidth = `${Math.min(MAX_TAG, room[side])}px`;
      const r = tag.getBoundingClientRect();
      if (!taken.some((t) => overlaps(r, t))) {
        taken.push(r);
        placed = true;
        break;
      }
    }
    if (placed) continue;
    el.classList.add('pin-collapsed');
    tag.style.maxWidth = '';
    for (const side of ['right', 'left'] as const) {
      el.dataset.side = side;
      const r = tag.getBoundingClientRect();
      if (r.width && r.left >= frame.left && r.right <= frame.right && !taken.some((t) => overlaps(r, t))) {
        taken.push(r);
        placed = true;
        break;
      }
    }
    if (!placed) el.classList.add('pin-hidden');
  }
}

/** An HTML element pinned to a map point, so markers and popups keep the HUD look on Google Maps. */
type Pin = google.maps.OverlayView & { el: HTMLElement; at: google.maps.LatLngLiteral };

function makePin(g: typeof google.maps, el: HTMLElement, at: google.maps.LatLngLiteral, layer: 'overlayMouseTarget' | 'floatPane'): Pin {
  class HtmlPin extends g.OverlayView {
    el = el;
    at = at;
    onAdd() {
      this.el.style.position = 'absolute';
      this.getPanes()?.[layer].appendChild(this.el);
    }
    draw() {
      const p = this.getProjection()?.fromLatLngToDivPixel(this.at);
      if (!p) return;
      // Centre the element on the point.
      this.el.style.left = `${p.x}px`;
      this.el.style.top = `${p.y}px`;
      this.el.style.transform = layer === 'floatPane' ? 'translate(-50%, calc(-100% - 16px))' : 'translate(-50%, -50%)';
    }
    onRemove() {
      this.el.remove();
    }
  }
  return new HtmlPin();
}

function popupBox(item: PlacedItem): HTMLElement {
  const box = document.createElement('div');
  Object.assign(box.style, {
    background: HUD.panel,
    border: `1px solid ${HUD.panelEdge}`,
    borderRadius: '10px',
    padding: '12px',
    boxShadow: '0 6px 24px rgba(0,0,0,0.5)',
    cursor: 'auto',
  });
  box.append(popupEl(item));
  // Clicks inside the popup (e.g. Directions) shouldn't reach the map and close it.
  box.addEventListener('click', (e) => e.stopPropagation());
  return box;
}

export function CityMap({ items, me, home, focusId, routeLine }: CityMapProps) {
  const box = useRef<HTMLDivElement>(null);
  const gRef = useRef<typeof google.maps | null>(null);
  const map = useRef<google.maps.Map | null>(null);
  const markers = useRef<Map<string, Pin>>(new Map());
  const extras = useRef<Pin[]>([]);
  const popup = useRef<{ id: string; pin: Pin } | null>(null);
  const route = useRef<google.maps.Polyline[]>([]);
  const itemsById = useRef<Map<string, PlacedItem>>(new Map());
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(GOOGLE_MAPS_KEY ? null : 'no Google Maps API key set');

  /** Your position and home first, then stops in order, so earlier stops keep their full tags. */
  const relayout = () => {
    if (!box.current) return;
    layoutTags(box.current, [...extras.current, ...markers.current.values()].map((p) => p.el));
  };

  const closePopup = () => {
    popup.current?.pin.setMap(null);
    popup.current = null;
  };
  const openPopup = (id: string) => {
    const g = gRef.current;
    const item = itemsById.current.get(id);
    if (!g || !map.current || !item) return;
    closePopup();
    const pin = makePin(g, popupBox(item), { lat: item.at.lat, lng: item.at.lng }, 'floatPane');
    pin.setMap(map.current);
    popup.current = { id, pin };
  };

  useEffect(() => {
    if (!GOOGLE_MAPS_KEY) return;
    let cancelled = false;
    // Google calls this when it rejects the key (API not enabled, billing off, or this site not allowed).
    (window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () =>
      !cancelled && setError('Google rejected the API key. Check that the Maps JavaScript API and billing are on, and that this site is allowed');
    loadGoogleMaps(GOOGLE_MAPS_KEY)
      .then((g) => {
        if (cancelled || !box.current) return;
        gRef.current = g;
        const m = new g.Map(box.current, {
          center: US_CENTER,
          zoom: 3,
          styles: NIGHT_CITY,
          backgroundColor: CITY.land,
          disableDefaultUI: true,
          zoomControl: true,
          clickableIcons: false,
          gestureHandling: 'greedy',
        });
        m.addListener('click', closePopup);
        // Re-lay out tags whenever the view settles.
        m.addListener('idle', relayout);
        // Route drawn under the pins: a soft glow plus a bright core line.
        route.current = [
          new g.Polyline({ map: m, strokeColor: HUD.pink, strokeOpacity: 0.25, strokeWeight: 12, clickable: false }),
          new g.Polyline({ map: m, strokeColor: HUD.pink, strokeOpacity: 1, strokeWeight: 3.5, clickable: false }),
        ];
        map.current = m;
        setReady(true);
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    const pins = markers.current;
    return () => {
      cancelled = true;
      pins.forEach((p) => p.setMap(null));
      pins.clear();
      extras.current.forEach((p) => p.setMap(null));
      route.current.forEach((l) => l.setMap(null));
      closePopup();
      map.current = null;
    };
  }, []);

  // Sync markers and frame them.
  useEffect(() => {
    const g = gRef.current;
    const m = map.current;
    if (!g || !m || !ready) return;
    itemsById.current = new Map(items.map((i) => [i.id, i]));
    markers.current.forEach((p) => p.setMap(null));
    markers.current.clear();
    for (const item of items) {
      const el = markerEl(item);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (popup.current?.id === item.id) closePopup();
        else openPopup(item.id);
      });
      const pin = makePin(g, el, { lat: item.at.lat, lng: item.at.lng }, 'overlayMouseTarget');
      pin.setMap(m);
      markers.current.set(item.id, pin);
    }
    if (popup.current && !itemsById.current.has(popup.current.id)) closePopup();
    else if (popup.current) openPopup(popup.current.id);

    extras.current.forEach((p) => p.setMap(null));
    extras.current = [
      ...(me ? [makePin(g, meEl(me.heading), me, 'overlayMouseTarget')] : []),
      ...(home ? [makePin(g, homeEl(), home, 'overlayMouseTarget')] : []),
    ];
    extras.current.forEach((p) => p.setMap(m));
    // Pins draw on the next frame; lay tags out once they're on the page.
    const frame = requestAnimationFrame(() => requestAnimationFrame(relayout));
    return () => cancelAnimationFrame(frame);
  }, [items, me, home, ready]);

  // Frame today's stops (plus you and home) whenever that set of places changes, not on every re-render,
  // so the view doesn't jump while the route loads or after you've panned. Waits briefly so stops that
  // are still being looked up land in one move instead of several.
  const points = [...items.map((i) => i.at), ...(me ? [me] : []), ...(home ? [home] : [])];
  const pointsKey = points.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).sort().join('|');
  useEffect(() => {
    const g = gRef.current;
    const m = map.current;
    if (!g || !m || !ready || !points.length) return;
    const t = setTimeout(() => {
      if (points.length === 1) {
        m.panTo(points[0]);
        m.setZoom(15);
        return;
      }
      const b = new g.LatLngBounds();
      points.forEach((p) => b.extend(p));
      // Extra room on the right for the zoom buttons.
      m.fitBounds(b, { top: 50, bottom: 50, left: 50, right: 80 });
      // Stops a block apart shouldn't zoom in to street level.
      g.event.addListenerOnce(m, 'idle', () => (m.getZoom() ?? 0) > 16 && m.setZoom(16));
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointsKey, ready]);

  useEffect(() => {
    if (!ready) return;
    const path = routeLine.map(([lng, lat]) => ({ lat, lng }));
    route.current.forEach((l) => l.setPath(path));
  }, [routeLine, ready]);

  useEffect(() => {
    const m = map.current;
    const item = focusId ? itemsById.current.get(focusId) : undefined;
    if (!m || !item) return;
    m.panTo(item.at);
    m.setZoom(Math.max(m.getZoom() ?? 0, 14));
    openPopup(item.id);
  }, [focusId, ready]);

  return (
    <div style={{ position: 'relative', height: '62vh', minHeight: 360, borderRadius: 12, overflow: 'hidden', border: `1px solid ${HUD.panelEdge}`, background: CITY.land }}>
      <style>{PIN_CSS}</style>
      <div ref={box} style={{ position: 'absolute', inset: 0 }} />
      {error ? (
        <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center', color: HUD.muted, font: '14px system-ui' }}>
          Couldn't load the map ({error}).
        </div>
      ) : null}
    </div>
  );
}
