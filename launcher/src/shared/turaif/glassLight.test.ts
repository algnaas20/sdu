import { expect, test } from "vitest";

import { glassLight } from "./glassLight";

const shape = { width: 200, height: 120, radius: 30 };
const at = (pixels: Uint8ClampedArray, x: number, y: number) => {
  const start = (y * shape.width + x) * 4;
  return { alpha: pixels[start + 3] };
};

test("the middle stays clear and the rim toward the lamp is the brightest", () => {
  const pixels = glassLight(shape);
  expect(at(pixels, 110, 70).alpha).toBeLessThan(50);
  const column = (x: number, rows: readonly number[]) => Math.max(...rows.map((y) => at(pixels, x, y).alpha));
  const rows = Array.from({ length: 16 }, (_, index) => index);
  const lit = column(60, rows);
  const away = column(
    60,
    rows.map((row) => shape.height - 1 - row),
  );
  expect(lit).toBeGreaterThan(130);
  expect(lit).toBeGreaterThan(away);
});

test("nothing is drawn outside the rounded corner", () => {
  expect(at(glassLight(shape), 1, 1).alpha).toBe(0);
});
