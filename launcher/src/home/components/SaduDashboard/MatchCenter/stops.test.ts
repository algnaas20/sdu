import { expect, test } from "vitest";

import { nextBox } from "./stops";

const box = (left: number, top: number, width: number, height: number) => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});

test("down a list goes one row, not to the last", () => {
  const rows = [0, 1, 2, 3].map((row) => box(0, row * 30, 500, 30));
  expect(nextBox(rows[0], rows, "ArrowDown")).toBe(1);
  expect(nextBox(rows[3], rows, "ArrowUp")).toBe(2);
  expect(nextBox(rows[3], rows, "ArrowDown")).toBeUndefined();
});

test("a list beside another is reached at the same height", () => {
  const table = [0, 1, 2, 3, 4].map((row) => box(600, 100 + row * 30, 900, 30));
  const games = [0, 1].map((row) => box(100, 120 + row * 85, 400, 76));
  expect(nextBox(table[4], [...table, ...games], "ArrowLeft")).toBe(6);
  expect(nextBox(games[0], [...table, ...games], "ArrowRight")).toBeLessThan(5);
});

test("sideways goes to the list at the same height, not up to a nearer tab", () => {
  const tabs = [0, 1, 2, 3].map((index) => box(100 + index * 370, 0, 370, 60));
  const left = box(100, 90, 700, 50);
  const right = box(850, 90, 700, 50);
  expect(nextBox(left, [...tabs, right], "ArrowRight")).toBe(4);
});

test("players on a pitch are reached one line after another", () => {
  const spot = (x: number, y: number) => box(x - 22, y - 22, 44, 44);
  const keeper = spot(100, 240);
  const defence = [60, 180, 300, 420].map((y) => spot(300, y));
  const middle = [80, 240, 400].map((y) => spot(500, y));
  const all = [keeper, ...defence, ...middle];
  expect([2, 3]).toContain(nextBox(keeper, all, "ArrowRight"));
  expect(nextBox(defence[0], all, "ArrowDown")).toBe(2);
  expect(nextBox(defence[0], all, "ArrowRight")).toBe(5);
});
