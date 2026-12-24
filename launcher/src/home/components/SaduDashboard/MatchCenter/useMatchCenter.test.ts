import { act, renderHook } from "@testing-library/preact";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { Match } from "../dashboardData";

import { useRound } from "./useMatchCenter";

const HOUR = 3600 * 1000;
const start = Date.UTC(2026, 11, 30, 12);
const game = (id: string, hours: number, teams: readonly [string, string], state = "pre") => ({
  id,
  date: new Date(start + hours * HOUR).toISOString(),
  competitions: [
    {
      status: { type: { state } },
      competitors: teams.map((team, index) => ({
        homeAway: index ? "away" : "home",
        score: state === "pre" ? "0" : "2",
        team: { id: team, displayName: "Team " + team },
      })),
    },
  ],
});
let board: ReturnType<typeof game>[] = [];
const asked: string[] = [];
const mine = { ...game("1", 60, ["1", "2"]), league: { name: "League", slug: "ksa.1" } } as unknown as Match;

const settle = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(100);
  });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(start);
  asked.length = 0;
  vi.stubGlobal("fetch", (url: string) => {
    asked.push(url);
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ events: board, leagues: [{ name: "League" }] }) });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("a round opened again after its games were played shows their results", async () => {
  board = [game("1", 60, ["1", "2"]), game("2", 30, ["3", "4"])];
  const first = renderHook(() => useRound("ksa.1", mine, true));
  await settle();
  expect(first.result.current?.value?.map(({ over }) => over)).toEqual([false, false]);
  first.unmount();
  const before = asked.length;
  expect(before).toBeGreaterThan(0);

  // Two days later the other game is long over.
  vi.setSystemTime(start + 48 * HOUR);
  board = [game("1", 60, ["1", "2"]), game("2", 30, ["3", "4"], "post")];
  const again = renderHook(() => useRound("ksa.1", mine, true));
  await settle();
  expect(asked.length).toBeGreaterThan(before);
  expect(again.result.current?.value?.filter(({ over }) => over)).toHaveLength(1);
  again.unmount();
});

test("a round left open follows a game that starts meanwhile, and is read anew after days behind an app", async () => {
  board = [game("11", 60, ["1", "2"]), game("12", 1, ["3", "4"])];
  const page = renderHook(() => useRound("ksa.1", { ...mine, id: "11" }, true));
  await settle();
  const states = () => page.result.current?.value?.map(({ live, over }) => (over && "over") || (live && "live") || "");
  expect(states()).toEqual(["", ""]);
  board = [game("11", 60, ["1", "2"]), game("12", 1, ["3", "4"], "in")];
  await act(async () => {
    await vi.advanceTimersByTimeAsync(62 * 60 * 1000);
  });
  expect(states()).toContain("live");

  let hidden = true;
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  board = [game("11", 60, ["1", "2"], "post"), game("12", 1, ["3", "4"], "post")];
  vi.setSystemTime(start + 72 * HOUR);
  hidden = false;
  document.dispatchEvent(new Event("visibilitychange"));
  await settle();
  expect(states()).toEqual(["over", "over"]);
  page.unmount();
});

test("the round of a game a month away is read once, not again and again", async () => {
  const away = 35 * 24;
  board = [game("21", away, ["1", "2"]), game("22", away + 2, ["3", "4"])];
  const match = { ...mine, id: "21", date: new Date(start + away * HOUR).toISOString() };
  const page = renderHook(() => useRound("ksa.1", match, true));
  await settle();
  expect(page.result.current?.value).toHaveLength(2);
  const before = asked.length;
  await act(async () => {
    await vi.advanceTimersByTimeAsync(3 * HOUR);
  });
  expect(asked).toHaveLength(before);
  expect(vi.getTimerCount()).toBeLessThan(3);
  page.unmount();
});
