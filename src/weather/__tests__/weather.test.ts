import { describe as suite, expect, it, vi } from 'vitest';

import { describe, fetchForecast, forecastUrl, parseForecast, weatherParts, weatherTip, type Forecast } from '../weather';

const raw = (over: { code?: number; hourly?: number[]; max?: number; min?: number } = {}) => ({
  current: { time: '2026-12-14T13:15', temperature_2m: 41.6, weather_code: over.code ?? 2, is_day: 1 },
  hourly: {
    time: Array.from({ length: 24 }, (_, h) => `2026-12-14T${String(h).padStart(2, '0')}:00`),
    precipitation_probability: over.hourly ?? Array(24).fill(10),
  },
  daily: { temperature_2m_max: [over.max ?? 45.2], temperature_2m_min: [over.min ?? 33.8], precipitation_probability_max: [70] },
});

const hourly = (from: number, chance: number) => Array.from({ length: 24 }, (_, h) => (h >= from ? chance : 5));

suite('weather', () => {
  it('builds a keyless Open-Meteo URL in °F', () => {
    const u = new URL(forecastUrl({ lat: 41.8781, lng: -87.6298 }));
    expect(u.host).toBe('api.open-meteo.com');
    expect(u.searchParams.get('latitude')).toBe('41.878');
    expect(u.searchParams.get('temperature_unit')).toBe('fahrenheit');
  });

  it('parses current, high/low, rain chance, and drops past hours', () => {
    const f = parseForecast(raw());
    expect(f).toMatchObject({ temp: 42, code: 2, isDay: true, high: 45, low: 34, rainChance: 70 });
    expect(f.hourly[0].time).toBe('2026-12-14T13:00');
    expect(f.hourly).toHaveLength(11);
  });

  it('labels WMO codes, with night icons', () => {
    expect(describe(0)).toEqual({ label: 'Clear', icon: '☀️' });
    expect(describe(0, false).icon).toBe('🌙');
    expect(describe(63).label).toBe('Rain');
    expect(describe(999).label).toBe('Unknown');
  });

  it('warns about rain later and ties it to stops', () => {
    const f = parseForecast(raw({ hourly: hourly(16, 60) }));
    expect(weatherTip(f, 2)).toBe('Rain after 4 PM. Plan outdoor stops early.');
    expect(weatherTip(f, 0)).toBe('Rain after 4 PM.');
  });

  it('says when rain now will ease', () => {
    const h = hourly(0, 5).map((_, i) => (i < 15 ? 80 : 5));
    const f = parseForecast(raw({ code: 61, hourly: h }));
    expect(weatherParts(f, 1)).toMatchObject({ headline: 'Raining now', tone: 'wet' });
    expect(weatherParts(parseForecast(raw({ code: 95 })), 0)).toMatchObject({ headline: 'Storms now', tone: 'storm' });
    expect(weatherParts(parseForecast(raw({ code: 73 })), 0)).toMatchObject({ headline: 'Snowing now', tone: 'snow' });
    expect(weatherTip(f, 1)).toBe('Raining now. Easing around 3 PM. Push outdoor stops later if you can.');
  });

  it('covers dry, hot and cold days', () => {
    const f: Forecast = parseForecast(raw());
    expect(weatherTip(f, 1)).toBe('Dry all day. Good day to run your stops.');
    expect(weatherTip(parseForecast(raw({ max: 94 })), 0)).toBe('Hot, high 94°.');
    expect(weatherParts(parseForecast(raw({ max: 94 })), 0).tone).toBe('hot');
    expect(weatherParts(parseForecast(raw({ min: 18 })), 0).tone).toBe('freezing');
    expect(weatherParts(f, 0).tone).toBe('dry');
    expect(weatherTip(parseForecast(raw({ min: 18 })), 1)).toBe('Freezing, low 18°. Layer up for your stops.');
  });

  it('throws on a failed request', async () => {
    const f = vi.fn(async () => ({ ok: false, status: 503 }) as Response);
    await expect(fetchForecast({ lat: 1, lng: 2 }, f as unknown as typeof fetch)).rejects.toThrow('503');
  });
});
