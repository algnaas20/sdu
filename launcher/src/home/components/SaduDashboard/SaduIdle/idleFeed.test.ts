import { beforeEach, expect, test } from "vitest";

import { type Match, setSaduCity, setSaduLanguage, type Weather } from "../dashboardData";

import { idleFeed } from "./idleFeed";

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;
/** Thursday, eight in the evening in Riyadh. */
const now = Date.UTC(2026, 11, 24, 17);
const show = { showDate: true, showTime: true, timeFormat: "12" } as const;

const game = (id: string, hours: number, state: string, extra: object = {}, name = ""): Match => ({
  id,
  date: new Date(now + hours * HOUR).toISOString(),
  league: { name: "Saudi Pro League", slug: "ksa.1" },
  competitions: [
    {
      status: { displayClock: "67'", type: { name, state } },
      competitors: ["Al Nassr", "Al Hilal"].map((displayName, index) => ({
        homeAway: index ? "away" : "home",
        score: String(2 - index),
        team: { displayName },
      })),
      ...extra,
    },
  ],
});

beforeEach(() => {
  setSaduCity(null);
  setSaduLanguage("ar");
});

test("the days follow each other from midnight to midnight, each with its Hijri date", () => {
  const { days, prayers } = idleFeed(now, show);
  expect(days).toHaveLength(8);
  expect(days[0]).toMatchObject({ from: Date.UTC(2026, 11, 23, 21), to: Date.UTC(2026, 11, 24, 21), moon: 15 });
  expect(days[0]).toMatchObject({ offset: 3 * HOUR });
  expect(days[0].hijri).toContain("رجب");
  days.slice(1).forEach((day, index) => expect(day.from).toBe(days[index].to));
  expect(prayers).toHaveLength(45);
  prayers.slice(1).forEach(({ at }, index) => expect(at).toBeGreaterThan(prayers[index].at));
  expect(prayers[prayers.length - 1].at).toBeGreaterThan(now + 6 * DAY);
});

test("the day the clock is changed carries no offset, the days round it do", () => {
  setSaduCity({ name: "London", country_code: "GB", latitude: 51.5, longitude: -0.1, timezone: "Europe/London" });
  const { days } = idleFeed(Date.UTC(2027, 2, 27, 12), show);
  expect(days.slice(0, 3).map((day) => ("offset" in day ? day.offset : undefined))).toEqual([0, undefined, HOUR]);
});

test("the game that is on comes first, then the result, then the next one", () => {
  const fixtures = [game("over", -3, "post"), game("on", -1, "in"), game("next", 48, "pre")];
  const { matches } = idleFeed(now, { ...show, fixtures });
  expect(matches.map(({ live, score }) => [score, live])).toEqual([
    ["2 – 1", true],
    ["2 – 1", false],
    ["", false],
    ["", false],
  ]);
  expect(matches[0]).toMatchObject({ home: "النصر", away: "الهلال", when: "67'" });
  // A day before kick-off the line changes from the weekday to the hour.
  expect(matches[2].until).toBe(now + 24 * HOUR);
  expect(matches[2].when).toContain("السبت");
  expect(matches[3].when).not.toContain("السبت");
});

test("a game put off carries no score, and one without an hour only its day", () => {
  const fixtures = [game("off", 2, "post", {}, "STATUS_POSTPONED"), game("open", 60, "pre", { timeValid: false })];
  const { matches } = idleFeed(now, { ...show, fixtures });
  expect(matches.find(({ when }) => when === "مؤجلة")).toMatchObject({ live: false, score: "" });
  const open = matches.filter(({ when }) => when !== "مؤجلة");
  expect(open).toHaveLength(2);
  open.forEach(({ when }) => expect(when).not.toMatch(/\d:\d/));
});

test("the forecast carries the weather on for a day, and an answer without numbers is left out", () => {
  const hour = (index: number) => new Date(now + 3 * HOUR + index * HOUR).toISOString().slice(0, 13) + ":00";
  const weather = {
    utc_offset_seconds: 10800,
    current: { temperature_2m: 15.3, weather_code: 0, is_day: 0 },
    hourly: {
      time: Array.from({ length: 40 }, (_, index) => hour(index)),
      temperature_2m: Array.from({ length: 40 }, (_, index) => (index === 5 ? undefined : 14)),
      weather_code: Array.from({ length: 40 }, () => 61),
    },
  } as unknown as Weather;
  const lines = idleFeed(now, { ...show, weather, weatherAt: now }).weather;
  expect(lines[0]).toMatchObject({ icon: "moon", temp: "15°", until: now + HOUR });
  expect(lines[1]).toMatchObject({ icon: "rain", temp: "14°" });
  expect(lines).toHaveLength(25);
  lines.slice(1).forEach(({ until }, index) => expect(until).toBeGreaterThan(lines[index].until));
  expect(lines.some(({ temp }) => temp.includes("NaN"))).toBe(false);
});
