import { expect, it } from "vitest";

import { SUN_AT_MS, toothAt } from "./screenToSun";

const read = (index: number, ms: number) => {
  const [x, y, turn, wide, tall, foot] = (
    /translate3d\((.*?)em, (.*?)em, 0\) rotate\((.*?)deg\) scale\((.*?), (.*?)\) translate3d\(0, (.*?)em/.exec(
      toothAt(index, ms),
    ) ?? []
  )
    .slice(1)
    .map(Number);
  return { foot, tall, turn, wide, x: x * 332, y: y * 332 };
};
const TEETH = [0, 1, 2, 3, 4, 5, 6, 7];

it("stands as a screen first: every foot on one of its edges, every point inside", () => {
  TEETH.forEach((index) => {
    const { turn, x, y } = read(index, 1000);
    expect(Math.abs(x) > 165 || Math.abs(y) > 105).toBe(true);
    const inward = -x * Math.sin((turn * Math.PI) / 180) + y * Math.cos((turn * Math.PI) / 180);
    expect(inward).toBeGreaterThan(0);
  });
});

it("ends as the sun: each tooth in its own size at its own place, turned a whole number of eighths", () => {
  TEETH.forEach((index) => {
    const { foot, tall, turn, wide, x, y } = read(index, SUN_AT_MS);
    expect([wide, tall]).toEqual([1, 1]);
    expect(turn % 360).toBeCloseTo((index * 45) % 360);
    // The foot is put back to where the drawing has it: nothing jumps when the animation ends.
    expect(Math.hypot(x, y)).toBeCloseTo(foot * 332, 0);
    expect(x).toBeCloseTo(Math.sin((index * Math.PI) / 4) * foot * 332, 0);
  });
});
