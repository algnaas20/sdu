import { expect, test } from "vitest";

import type { Weather } from "./dashboardData";
import { weatherAlert } from "./weatherAlert";

const now = Date.UTC(2026, 11, 24, 9);
const weather = (high: number, hours: readonly [code: number, chance: number][] = []): Weather => ({
  utc_offset_seconds: 0,
  current: { temperature_2m: 20, weather_code: 0 },
  daily: { temperature_2m_max: [high], temperature_2m_min: [10] },
  hourly: {
    time: hours.map((_, index) => new Date(now + index * 3600000).toISOString().slice(0, 16)),
    temperature_2m: hours.map(() => 20),
    weather_code: hours.map(([code]) => code),
    precipitation_probability: hours.map(([, chance]) => chance),
  },
});

test("an ordinary day says nothing", () => {
  expect(weatherAlert(weather(30, [[0, 0]]), 60, now)).toBeUndefined();
  expect(weatherAlert(undefined, 5000, now)).toBeUndefined();
});

test("dust, and a dust storm", () => {
  expect(weatherAlert(weather(30), 500, now)).toEqual({ kind: "dust", heavy: false });
  expect(weatherAlert(weather(30), 2588, now)).toEqual({ kind: "dust", heavy: true });
});

test("rain in the next hours only when it is likely", () => {
  const later: [number, number][] = [
    [0, 0],
    [61, 30],
    [61, 70],
  ];
  expect(weatherAlert(weather(30, later), 0, now)).toEqual({ kind: "rain", at: now + 2 * 3600000 });
});

test("a storm outranks dust, dust outranks heat", () => {
  expect(weatherAlert(weather(47, [[95, 80]]), 900, now)?.kind).toBe("storm");
  expect(weatherAlert(weather(47), 900, now)?.kind).toBe("dust");
  expect(weatherAlert(weather(47), 10, now)).toEqual({ kind: "heat", high: 47 });
});
