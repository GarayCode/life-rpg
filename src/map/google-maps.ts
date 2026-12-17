/// <reference types="google.maps" />

/** Browser key for the Maps JavaScript API. Restrict it by HTTP referrer in Google Cloud; it ships to the browser. */
export const GOOGLE_MAPS_KEY = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ?? '';

let loading: Promise<typeof google.maps> | null = null;

/** Loads the Maps JavaScript API once and resolves with `google.maps`. */
export function loadGoogleMaps(key: string): Promise<typeof google.maps> {
  if (typeof window !== 'undefined' && window.google?.maps?.Map) return Promise.resolve(window.google.maps);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const cb = '__lifeRpgMapsReady';
    const w = window as unknown as Record<string, unknown>;
    w[cb] = () => {
      delete w[cb];
      resolve(window.google.maps);
    };
    const params = new URLSearchParams({ key, v: 'weekly', loading: 'async', callback: cb });
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?${params}`;
    s.async = true;
    s.onerror = () => {
      loading = null;
      s.remove();
      reject(new Error('Google Maps failed to load'));
    };
    document.head.append(s);
  });
  return loading;
}
