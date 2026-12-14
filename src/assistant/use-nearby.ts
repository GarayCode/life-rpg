import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import type { GameState } from '@/data/state';
import { createGeocoder, isPlace } from '@/map/geocode';

import { placesNearby, type Place } from './nearby';

const KEY = 'life-rpg/assistant/nearby/v1';
const geocoder = createGeocoder();

/** Location reminders run in the browser while the app is open. The phone app needs a location module first. */
export const nearbySupported = () => Platform.OS === 'web' && typeof navigator !== 'undefined' && !!navigator.geolocation;

export type NearbyAlert = { title: string; place: string; metres: number };

/**
 * Watches where you are and, when you come within ~300 m of a place on today's open missions,
 * sends a notification ("Near Trader Joe's: pick up groceries") once per mission per day.
 */
export function useNearby(state: GameState, today: string) {
  const [enabled, setEnabled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [alerts, setAlerts] = useState<NearbyAlert[]>([]);
  const [places, setPlaces] = useState<Place[]>([]);
  const announced = useRef(new Set<string>());

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => setEnabled(v === 'on' && nearbySupported()))
      .catch(() => {});
  }, []);

  // Look up today's open mission places.
  const wanted = state.missions
    .filter((m) => m.acceptedOn === today && m.status === 'active' && m.location && isPlace(m.location))
    .map((m) => ({ key: `${m.id}@${today}`, title: m.title, place: state.locationFixes?.[m.location!] ?? m.location! }));
  const wantedKey = wanted.map((w) => `${w.key}|${w.place}`).join('\n');
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    Promise.all(wanted.map((w) => geocoder.geocode(w.place).then((at) => (at ? { ...w, at } : null), () => null))).then(
      (found) => live && setPlaces(found.filter((p): p is Place => !!p)),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, wantedKey]);

  useEffect(() => {
    if (!enabled || !places.length || !nearbySupported()) return;
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const hits = placesNearby({ lat: p.coords.latitude, lng: p.coords.longitude }, places, announced.current);
        if (!hits.length) return;
        hits.forEach((h) => announced.current.add(h.key));
        setAlerts((a) => [...hits.map((h) => ({ title: h.title, place: h.place, metres: h.metres })), ...a].slice(0, 3));
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted')
          for (const h of hits) new Notification(`Near ${h.place.split(',')[0]}`, { body: h.title, tag: `near:${h.key}` });
      },
      () => setError('Location is off. Allow location for this site to get nearby reminders.'),
      { enableHighAccuracy: false, maximumAge: 60_000, timeout: 30_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled, places]);

  /** Call from a tap: browsers only ask for location and notifications from one. */
  const toggle = async () => {
    if (enabled) {
      setEnabled(false);
      setAlerts([]);
      AsyncStorage.setItem(KEY, 'off').catch(() => {});
      return;
    }
    setError(null);
    if (!nearbySupported()) return setError('Nearby reminders need location, which this device does not offer here.');
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') await Notification.requestPermission().catch(() => 'denied');
    navigator.geolocation.getCurrentPosition(
      () => {
        setEnabled(true);
        AsyncStorage.setItem(KEY, 'on').catch(() => {});
      },
      () => setError('Location permission was denied, so nearby reminders are off.'),
      { timeout: 10_000 },
    );
  };

  return { enabled, toggle, alerts, error, watching: places.length };
}
