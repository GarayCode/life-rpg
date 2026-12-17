import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { createGeocoder, type LatLng } from '@/map/geocode';

import { fetchForecast, type Forecast } from './weather';

const geocoder = createGeocoder();
/** Refresh at most this often; Open-Meteo updates hourly. */
const TTL_MS = 15 * 60_000;
let cached: { key: string; at: number; forecast: Forecast } | null = null;

export type WeatherSource = 'here' | 'home';
export type WeatherState = {
  forecast: Forecast | null;
  source: WeatherSource | null;
  loading: boolean;
  error: string | null;
  /** Asks for location permission and switches to where you are. */
  useMyLocation: (() => void) | null;
};

const canLocate = () => Platform.OS === 'web' && typeof navigator !== 'undefined' && !!navigator.geolocation;

function locate(): Promise<LatLng> {
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      reject,
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 10 * 60_000 },
    ),
  );
}

/** True when the browser already allows location, so asking won't pop a prompt. */
async function locationGranted(): Promise<boolean> {
  try {
    const p = await navigator.permissions?.query({ name: 'geolocation' as PermissionName });
    return p?.state === 'granted';
  } catch {
    return false;
  }
}

/** Today's weather where you are, or at your Home address if location is off. */
export function useWeather(homeAddress: string): WeatherState {
  const [here, setHere] = useState<LatLng | null>(null);
  const [home, setHome] = useState<{ address: string; at: LatLng | null } | null>(null);
  const [result, setResult] = useState<{ key: string; forecast: Forecast | null; error: string | null } | null>(null);
  const [locError, setLocError] = useState<string | null>(null);
  const [openedAt] = useState(() => Date.now());

  useEffect(() => {
    let live = true;
    if (canLocate())
      locationGranted().then((ok) => ok && locate().then((at) => live && setHere(at), () => undefined));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!homeAddress) return;
    let live = true;
    geocoder.geocode(homeAddress).then(
      (at) => live && setHome({ address: homeAddress, at }),
      () => live && setHome({ address: homeAddress, at: null }),
    );
    return () => {
      live = false;
    };
  }, [homeAddress]);

  const homeAt = home && home.address === homeAddress ? home.at : null;
  const at = here ?? homeAt;
  const source: WeatherSource | null = here ? 'here' : homeAt ? 'home' : null;
  const key = at ? `${at.lat.toFixed(2)},${at.lng.toFixed(2)}` : null;
  const fresh = key && cached && cached.key === key && openedAt - cached.at < TTL_MS ? cached.forecast : null;

  useEffect(() => {
    if (!at || !key || fresh) return;
    let live = true;
    fetchForecast(at).then(
      (forecast) => {
        cached = { key, at: Date.now(), forecast };
        if (live) setResult({ key, forecast, error: null });
      },
      () => live && setResult({ key, forecast: null, error: 'Weather is unavailable right now.' }),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const mine = result && result.key === key ? result : null;
  const useMyLocation =
    canLocate() && !here
      ? () =>
          locate().then(setHere, () =>
            setLocError(homeAt ? null : 'Location permission was denied. Add your home on the Account tab instead.'),
          )
      : null;

  return {
    forecast: fresh ?? mine?.forecast ?? null,
    source,
    loading: !!key && !fresh && !mine,
    error: locError ?? mine?.error ?? null,
    useMyLocation,
  };
}
