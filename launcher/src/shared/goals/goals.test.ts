import { expect, test } from "vitest";

import { BOARD, createGoalKeeper, gamesOn, type GoalGame, type Scored } from "./goals";

const AT = 1_800_000_000_000;
const MINUTE = 60_000;
const game: GoalGame = {
  at: AT,
  id: "7",
  path: "ksa.1/scoreboard?dates=20261229",
  home: { id: "929", mine: true, name: "الهلال" },
  away: { id: "817", mine: false, name: "النصر" },
};
const board = (home: unknown, away: unknown, clock = "63'", state = "in"): Scored[] => [
  {
    id: "7",
    status: { displayClock: clock, type: { state } },
    competitions: [
      {
        competitors: [
          { homeAway: "home", score: home, team: { id: "929" } },
          { homeAway: "away", score: away, team: { id: "817" } },
        ],
      },
    ],
  },
];

test("a goal of his team is told once, with the score and the minute", () => {
  const keeper = createGoalKeeper();
  expect(keeper.look([game], board("1", "1"), "هدف!", AT)).toEqual([]);
  expect(keeper.look([game], board("2", "1"), "هدف!", AT + MINUTE)).toEqual([
    { line: "الهلال 2 - 1 النصر", minute: "63'", what: "هدف! الهلال" },
  ]);
  expect(keeper.look([game], board("2", "1"), "هدف!", AT + 2 * MINUTE)).toEqual([]);
});

test("the other side's goal, a goal taken back and an answer without a score say nothing", () => {
  const keeper = createGoalKeeper();
  keeper.look([game], board("1", "0"), "هدف!", AT);
  expect(keeper.look([game], board("1", "1"), "هدف!", AT + MINUTE)).toEqual([]);
  expect(keeper.look([game], board("0", "1"), "هدف!", AT + 2 * MINUTE)).toEqual([]);
  expect(keeper.look([game], board("", undefined), "هدف!", AT + 3 * MINUTE)).toEqual([]);
  expect(keeper.look([game], [], "هدف!", AT + 3 * MINUTE)).toEqual([]);
  expect(keeper.look([game], board("1", "1"), "هدف!", AT + 4 * MINUTE)).toHaveLength(1);
});

test("what happened while the TV slept is no news", () => {
  const keeper = createGoalKeeper();
  keeper.look([game], board("0", "0"), "هدف!", AT);
  expect(keeper.look([game], board("3", "0"), "هدف!", AT + 30 * MINUTE)).toEqual([]);
  expect(keeper.look([game], board("4", "0"), "هدف!", AT + 31 * MINUTE)).toHaveLength(1);
});

test("scores are asked for only while a game is on", () => {
  expect(gamesOn([game], AT - 10 * MINUTE)).toEqual([]);
  expect(gamesOn([game], AT + 90 * MINUTE)).toEqual([game]);
  expect(gamesOn([game], AT + 4 * 60 * MINUTE)).toEqual([]);
  const keeper = createGoalKeeper();
  expect(keeper.wanted([game], AT)).toEqual([game]);
  keeper.look([game], board("1", "0", "FT", "post"), "هدف!", AT + 95 * MINUTE);
  expect(keeper.wanted([game], AT + 96 * MINUTE)).toEqual([]);
});

test("only a scoreboard is an address", () => {
  expect(BOARD.test(game.path)).toBe(true);
  expect(BOARD.test("../x/scoreboard?dates=20261229")).toBe(false);
  expect(BOARD.test("ksa.1/scoreboard?dates=20261229&x=1")).toBe(false);
});
