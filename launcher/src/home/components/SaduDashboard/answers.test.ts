import { expect, test } from "vitest";

import { isMatch, isWeather } from "./answers";

test("a weather answer needs a temperature now and hours to come", () => {
  const weather = {
    current: { temperature_2m: 20 },
    hourly: { time: ["2026-12-24T20:00"], temperature_2m: [19] },
    daily: { time: ["2026-12-24"], temperature_2m_max: [21], temperature_2m_min: [9] },
  };
  expect(isWeather(weather)).toBe(true);
  expect(isWeather({ ...weather, daily: undefined })).toBe(true);
  expect(isWeather({ ...weather, daily: {} })).toBe(false);
  expect(isWeather({ ...weather, current: {} })).toBe(false);
  expect(isWeather({ ...weather, hourly: { time: [], temperature_2m: [] } })).toBe(false);
  expect([undefined, null, "busy", { error: true }].some(isWeather)).toBe(false);
});

test("a game needs an id, a day and teams with names", () => {
  const match = {
    id: "1",
    date: "2026-12-27T16:00Z",
    competitions: [{ competitors: [{ team: { displayName: "Al Nassr" } }, { team: { displayName: "Al Wasl" } }] }],
  };
  expect(isMatch(match)).toBe(true);
  expect(isMatch({ ...match, date: "soon" })).toBe(false);
  expect(isMatch({ ...match, competitions: [] })).toBe(false);
  expect(isMatch({ ...match, competitions: [{ competitors: [{ team: {} }] }] })).toBe(false);
  expect(isMatch({ ...match, competitions: [{ competitors: [null] }] })).toBe(false);
});
