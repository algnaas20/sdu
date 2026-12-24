import { beforeEach, describe, expect, test } from "vitest";

import type { Match } from "./dashboardData";
import { keepStarted, nextLook, readMatches, RESULT_MS, saveMatches, scoreboards, withScores } from "./matchFeed";

const HOUR = 3600 * 1000;
const now = Date.UTC(2026, 11, 27, 17);
const match = (id: string, hours: number, state = "pre"): Match => ({
  id,
  date: new Date(now + hours * HOUR).toISOString(),
  league: { name: "Saudi Pro League", slug: "ksa.1" },
  competitions: [{ status: { type: { state } }, competitors: [{ score: "2", team: { displayName: "Al Nassr" } }] }],
});

describe("a game that has started", () => {
  test("stays on the card although the schedule dropped it, until its result is old", () => {
    const next = [match("later", 100)];
    expect(keepStarted([match("on", -1)], next, now).map((entry) => entry.id)).toEqual(["on", "later"]);
    expect(keepStarted([match("old", -RESULT_MS / HOUR - 0.1)], next, now).map((entry) => entry.id)).toEqual(["later"]);
  });

  test("is read from one scoreboard per league and day, and not again once it is over", () => {
    expect(scoreboards([match("a", -1), match("b", -0.5), match("c", 50)], now)).toEqual([
      "ksa.1/scoreboard?dates=20261227",
    ]);
    expect(scoreboards([match("a", -2, "post")], now)).toEqual([]);
    const gulf = { ...match("g", -1), league: { name: "Arabian Gulf Cup", slug: "global.gulf_cup" } };
    expect(scoreboards([gulf], now)).toEqual(["global.gulf_cup/scoreboard?dates=20261227"]);
  });

  test("takes score and state from the scoreboard and keeps its league", () => {
    const [merged] = withScores([match("a", -1)], [{ ...match("a", -1, "in"), league: undefined }]);
    expect(merged.competitions[0].status?.type?.state).toBe("in");
    expect(merged.league?.name).toBe("Saudi Pro League");
  });
});

test("looks every 20 seconds during a game, and wakes for the next kick-off", () => {
  expect(nextLook([match("a", -1, "in")], now)).toBe(20 * 1000);
  expect(nextLook([match("a", -2, "post"), match("b", 90)], now)).toBe(5 * 60 * 1000);
  expect(nextLook([match("b", 4 / 60)], now)).toBe(2 * 60 * 1000);
});

describe("saved matches", () => {
  beforeEach(() => localStorage.clear());
  test("come back only for the same two teams", () => {
    saveMatches({ key: "929,817", at: now, fixtures: [[match("a", 5)], []] });
    expect(readMatches("929,817")?.fixtures[0][0].id).toBe("a");
    expect(readMatches("929,2276")).toBeUndefined();
  });
});
