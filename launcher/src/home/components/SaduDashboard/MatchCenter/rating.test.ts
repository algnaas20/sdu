import { expect, test } from "vitest";

import { ratingFrom, ratingLevel } from "./rating";

// Real sheets of games played in December 2026.
const SHEETS = {
  Bento: {
    position: "G",
    numbers: {
      minutes: 90.0,
      totalPasses: 21.0,
      passPct: 0.667,
      accuratePasses: 14.0,
      totalClearance: 1.0,
      saves: 1.0,
      goalsConceded: 2.0,
      goalDifference: -2.0,
    },
  },
  "Cristiano Ronaldo": {
    position: "F",
    numbers: {
      minutes: 90.0,
      totalGoals: 2.0,
      shotsOnTarget: 3.0,
      shotsOffTarget: 3.0,
      totalPasses: 19.0,
      passPct: 0.737,
      accuratePasses: 14.0,
      totalClearance: 1.0,
      foulsCommitted: 1.0,
      goalsConceded: 2.0,
    },
  },
  "Kylian Mbappé": {
    position: "F",
    numbers: {
      minutes: 88.0,
      totalGoals: 2.0,
      goalAssists: 1.0,
      shotsOnTarget: 4.0,
      shotsOffTarget: 2.0,
      shotAssists: 2.0,
      totalPasses: 38.0,
      passPct: 0.842,
      accuratePasses: 32.0,
      wonContest: 1.0,
      duelsWon: 1.0,
      duelsLost: 6.0,
      foulsCommitted: 3.0,
      yellowCards: 1.0,
      goalDifference: 2.0,
    },
  },
  "Awad Dahal": {
    position: "RB",
    numbers: {
      minutes: 81.0,
      totalPasses: 19.0,
      passPct: 0.684,
      accuratePasses: 13.0,
      totalClearance: 3.0,
      foulsCommitted: 2.0,
      goalsConceded: 4.0,
      goalDifference: -4.0,
    },
  },
} as const;
const mark = (name: keyof typeof SHEETS) => ratingFrom(SHEETS[name].position, SHEETS[name].numbers) ?? 0;

test("two goals and an assist stand out, a beaten back does not", () => {
  expect(mark("Kylian Mbappé")).toBe(9);
  expect(mark("Cristiano Ronaldo")).toBe(7.9);
  expect(mark("Bento")).toBe(5.5);
  expect(mark("Awad Dahal")).toBe(4.8);
});

test("a few minutes earn no mark, and no mark leaves the scale", () => {
  expect(ratingFrom("F", { minutes: 9, totalGoals: 1 })).toBeUndefined();
  expect(ratingFrom("F", {})).toBeUndefined();
  expect(ratingFrom("F", { minutes: 90, totalGoals: 7 })).toBe(10);
  expect(ratingFrom("G", { minutes: 90, goalsConceded: 9, redCards: 1, goalDifference: -9 })).toBe(3);
});

test("the back line answers for goals let in more than the attack", () => {
  const beaten = { minutes: 90, goalsConceded: 3 };
  expect(ratingFrom("CD-L", beaten)).toBeLessThan(ratingFrom("F", beaten) ?? 0);
});

test("the colour of a mark", () => {
  expect([8, 7, 6, 5].map(ratingLevel)).toEqual(["high", "good", "fair", "low"]);
});
