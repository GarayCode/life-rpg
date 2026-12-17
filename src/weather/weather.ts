/**
 * Today's weather from Open-Meteo (https://open-meteo.com): free, no account or API key.
 * Its free tier is for non-commercial use; a public release should move to a paid plan.
 */
import type { LatLng } from '@/map/geocode';

export type Forecast = {
  /** Current temperature, °F. */
  temp: number;
  code: number;
  isDay: boolean;
  high: number;
  low: number;
  /** Highest chance of rain today, 0–100. */
  rainChance: number;
  /** Hourly rain chance for the rest of today: ISO local time ("2026-12-14T16:00") → 0–100. */
  hourly: { time: string; chance: number }[];
};

/** WMO weather codes → a short label and an icon. */
const CODES: [number[], string, string, string?][] = [
  [[0], 'Clear', '☀️', '🌙'],
  [[1], 'Mostly clear', '🌤️', '🌙'],
  [[2], 'Partly cloudy', '⛅', '☁️'],
  [[3], 'Overcast', '☁️'],
  [[45, 48], 'Fog', '🌫️'],
  [[51, 53, 55, 56, 57], 'Drizzle', '🌦️', '🌧️'],
  [[61, 63, 65, 66, 67, 80, 81, 82], 'Rain', '🌧️'],
  [[71, 73, 75, 77, 85, 86], 'Snow', '🌨️'],
  [[95, 96, 99], 'Thunderstorms', '⛈️'],
];

export function describe(code: number, isDay = true): { label: string; icon: string } {
  const hit = CODES.find(([codes]) => codes.includes(code));
  if (!hit) return { label: 'Unknown', icon: '🌡️' };
  const [, label, day, night] = hit;
  return { label, icon: isDay ? day : (night ?? day) };
}

export function forecastUrl({ lat, lng }: LatLng): string {
  const p = new URLSearchParams({
    latitude: lat.toFixed(3),
    longitude: lng.toFixed(3),
    current: 'temperature_2m,weather_code,is_day',
    hourly: 'precipitation_probability',
    daily: 'temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    temperature_unit: 'fahrenheit',
    timezone: 'auto',
    forecast_days: '1',
  });
  return `https://api.open-meteo.com/v1/forecast?${p}`;
}

type Raw = {
  current: { time: string; temperature_2m: number; weather_code: number; is_day: number };
  hourly: { time: string[]; precipitation_probability: (number | null)[] };
  daily: { temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max: (number | null)[] };
};

export function parseForecast(raw: Raw): Forecast {
  const nowHour = raw.current.time.slice(0, 13);
  return {
    temp: Math.round(raw.current.temperature_2m),
    code: raw.current.weather_code,
    isDay: raw.current.is_day === 1,
    high: Math.round(raw.daily.temperature_2m_max[0]),
    low: Math.round(raw.daily.temperature_2m_min[0]),
    rainChance: raw.daily.precipitation_probability_max[0] ?? 0,
    hourly: raw.hourly.time
      .map((time, i) => ({ time, chance: raw.hourly.precipitation_probability[i] ?? 0 }))
      .filter((h) => h.time.slice(0, 13) >= nowHour),
  };
}

export async function fetchForecast(at: LatLng, f: typeof fetch = fetch): Promise<Forecast> {
  const res = await f(forecastUrl(at));
  if (!res.ok) throw new Error(`Weather error ${res.status}`);
  return parseForecast((await res.json()) as Raw);
}

/** Rain chance at or above this counts as "rain likely". */
export const RAIN_LIKELY = 50;

const hourLabel = (iso: string) => {
  const h = Number(iso.slice(11, 13));
  return `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
};

const isWet = (code: number) => /Drizzle|Rain|Snow|Thunder/.test(describe(code).label);

/** What kind of weather the headline is about; the HUD colours it. */
export type WeatherTone = 'storm' | 'wet' | 'snow' | 'hot' | 'freezing' | 'fog' | 'dry';

/**
 * A short headline ("Raining now", "Rain after 4 PM") for the weather row, its tone, and advice that
 * ties it to the rest of today's stops. `stopsLeft` is how many of Today's Stops are not done yet.
 */
export function weatherParts(f: Forecast, stopsLeft: number): { headline: string; tone: WeatherTone; advice: string } {
  const stops = stopsLeft > 0;
  const label = describe(f.code).label;
  if (isWet(f.code)) {
    const tone: WeatherTone = /Thunder/.test(label) ? 'storm' : /Snow/.test(label) ? 'snow' : 'wet';
    const dryAt = f.hourly.find((h) => h.chance < RAIN_LIKELY / 2);
    const headline = tone === 'storm' ? 'Storms now' : `${tone === 'snow' ? 'Snowing' : 'Raining'} now`;
    if (dryAt && dryAt !== f.hourly[0])
      return { headline, tone, advice: `Easing around ${hourLabel(dryAt.time)}.${stops ? ' Push outdoor stops later if you can.' : ''}` };
    return { headline, tone, advice: stops ? 'Bring a jacket for your stops.' : '' };
  }
  const wetAt = f.hourly.find((h) => h.chance >= RAIN_LIKELY);
  if (wetAt) return { headline: `Rain after ${hourLabel(wetAt.time)}`, tone: 'wet', advice: stops ? 'Plan outdoor stops early.' : '' };
  if (f.high >= 90) return { headline: `Hot, high ${f.high}°`, tone: 'hot', advice: stops ? 'Bring water for your stops.' : '' };
  if (f.low <= 32) return { headline: `Freezing, low ${f.low}°`, tone: 'freezing', advice: stops ? 'Layer up for your stops.' : '' };
  if (label === 'Fog') return { headline: 'Foggy now', tone: 'fog', advice: stops ? 'Allow extra driving time.' : '' };
  return { headline: 'Dry all day', tone: 'dry', advice: stops ? 'Good day to run your stops.' : '' };
}

/** Headline and advice as one line. */
export function weatherTip(f: Forecast, stopsLeft: number): string {
  const { headline, advice } = weatherParts(f, stopsLeft);
  return `${headline}.${advice ? ` ${advice}` : ''}`;
}
