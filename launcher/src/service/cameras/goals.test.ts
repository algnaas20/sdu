import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { GoalPlan, Scored } from "../../shared/goals/goals";

import { createGoals } from "./goals";

const AT = 1_800_000_000_000;
const MINUTE = 60_000;
const plan = (alerts: GoalPlan["alerts"] = "all"): GoalPlan => ({
  alerts,
  except: ["a"],
  word: "هدف!",
  games: [
    {
      at: AT,
      id: "7",
      path: "ksa.1/scoreboard?dates=20261229",
      home: { id: "929", mine: true, name: "الهلال" },
      away: { id: "817", mine: true, name: "النصر" },
    },
  ],
});
let score = [0, 0];
const read = vi.fn((_: string): Promise<readonly Scored[]> =>
  Promise.resolve([
    {
      id: "7",
      status: { displayClock: "12'", type: { state: "in" } },
      competitions: [
        {
          competitors: [
            { score: String(score[0]), team: { id: "929" } },
            { score: String(score[1]), team: { id: "817" } },
          ],
        },
      ],
    },
  ]),
);
let goals: ReturnType<typeof createGoals>;
const told = vi.fn();
const pass = async (ms: number) => {
  for (let gone = 0; gone < ms; gone += 30_000) {
    goals.heard();
    await vi.advanceTimersByTimeAsync(30_000);
  }
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  score = [0, 0];
  goals = createGoals(told, read);
});
afterEach(() => {
  goals.stop();
  vi.useRealTimers();
});

test("asks only while the game is on, and tells of each goal once", async () => {
  vi.setSystemTime(AT - 60 * MINUTE);
  expect(goals.take(plan())).toBe(true);
  await pass(50 * MINUTE);
  expect(read).not.toHaveBeenCalled();
  expect(goals.answer().choice.on).toBe(false);
  await pass(14 * MINUTE);
  expect(read).toHaveBeenCalledWith("ksa.1/scoreboard?dates=20261229");
  expect(goals.answer().choice).toMatchObject({ alerts: "all", except: ["a"], on: true });
  score = [0, 1];
  await pass(2 * MINUTE);
  expect(told).toHaveBeenCalledOnce();
  expect(goals.answer().notice).toMatchObject({ id: 1, line: "الهلال 0 - 1 النصر", minute: "12'", what: "هدف! النصر" });
});

test("nobody listens or nothing is wanted: nothing is asked", async () => {
  vi.setSystemTime(AT + MINUTE);
  goals.take(plan());
  await vi.advanceTimersByTimeAsync(10 * MINUTE);
  expect(read).not.toHaveBeenCalled();
  goals.take(plan("off"));
  await pass(5 * MINUTE);
  expect(read).not.toHaveBeenCalled();
  expect(goals.take({ alerts: "all" })).toBe(false);
});
