import type { Weather } from "./dashboardData";

/** One line on the weather card, only when the sky calls for it. The strongest reason wins. */
export type WeatherAlert =
  | { readonly kind: "dust"; readonly heavy: boolean }
  | { readonly kind: "heat"; readonly high: number }
  | { readonly kind: "rain"; readonly at: number }
  | { readonly kind: "storm"; readonly at: number };

const HOUR = 3600 * 1000;
const AHEAD_HOURS = 6;
/**
 * The service works its dust out and hardly ever sees it: over Riyadh in 2026 it said more than this in 7670 hours, and the
 * airport saw dust in 585 of them. With strong gusts besides it was right in 82 of 100 (docs of the owner, 2026-12-26).
 */
const DUSTY = 400;
export const DUST_GUSTS = 50;
const HEAVY_DUST = 1200;
const HOT = 45;
const LIKELY_RAIN = 50;

const isStorm = (code: number | undefined) => code !== undefined && code >= 95;
const isRain = (code: number | undefined) =>
  code !== undefined && ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || isStorm(code));

export const weatherAlert = (
  weather: Weather | undefined,
  dust: number | undefined,
  now: number,
): WeatherAlert | undefined => {
  if (!weather) {
    return undefined;
  }
  const offset = (weather.utc_offset_seconds ?? 3 * 3600) * 1000;
  const ahead = weather.hourly.time
    .map((value, index) => ({
      at: Date.parse(value + "Z") - offset,
      code: weather.hourly.weather_code?.[index],
      chance: weather.hourly.precipitation_probability?.[index] ?? 0,
    }))
    .filter((hour) => hour.at > now - HOUR && hour.at <= now + AHEAD_HOURS * HOUR && hour.chance >= LIKELY_RAIN);
  const storm = ahead.find((hour) => isStorm(hour.code));
  if (storm) {
    return { kind: "storm", at: Math.max(now, storm.at) };
  }
  if (dust !== undefined && dust >= DUSTY && (weather.current.wind_gusts_10m ?? 0) >= DUST_GUSTS) {
    return { kind: "dust", heavy: dust >= HEAVY_DUST };
  }
  const rain = ahead.find((hour) => isRain(hour.code));
  if (rain) {
    return { kind: "rain", at: Math.max(now, rain.at) };
  }
  const high = weather.daily?.temperature_2m_max[0];
  return high !== undefined && high >= HOT ? { kind: "heat", high: Math.round(high) } : undefined;
};
