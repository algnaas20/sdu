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

test("the pitch is five rows: left runs along one, down along a line of players", () => {
  const spot = (x: number, row: number) => box(x - 75, row * 95 + 12, 150, 70);
  // Back four, two in front of them, three, one; then the other side's front three.
  const dahal = spot(1478, 0);
  const all = [
    spot(1478, 1),
    spot(1478, 3),
    spot(1478, 4),
    spot(1335, 1),
    spot(1335, 3),
    spot(1192, 0),
    spot(1192, 2),
    spot(1192, 4),
    spot(1048, 2),
    spot(872, 0),
    spot(872, 2),
    spot(872, 4),
  ];
  expect(nextBox(dahal, all, "ArrowLeft")).toBe(5);
  expect(nextBox(all[5], all, "ArrowLeft")).toBe(9);
  expect(nextBox(all[5], all, "ArrowDown")).toBe(6);
  expect(nextBox(dahal, all, "ArrowDown")).toBe(0);
  expect(nextBox(all[0], all, "ArrowLeft")).toBe(3);
  // The end of a row is the end.
  expect(nextBox(all[9], all, "ArrowLeft")).toBeUndefined();
  expect(nextBox(dahal, all, "ArrowRight")).toBeUndefined();
});

test("a short list beside a long table is entered where it is closest, but only when it is another list", () => {
  const rows = Array.from({ length: 18 }, (_, row) => box(600, row * 30, 900, 30));
  const games = [box(100, 0, 400, 76), box(100, 85, 400, 76)];
  expect(nextBox(rows[15], games, "ArrowLeft", () => true)).toBe(1);
  expect(nextBox(rows[15], games, "ArrowLeft")).toBeUndefined();
});
