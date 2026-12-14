import { describe, expect, it } from "vitest";

import { IDLE_MIN_STEP, IDLE_SPEED_PX_PER_S, idleDriftMs, pickIdlePlace } from "./useIdleDrift";

const sequence = (values: number[]) => {
  let index = 0;
  return () => values[index++ % values.length];
};

describe("pickIdlePlace", () => {
  it("keeps the card inside the room it is given", () => {
    for (let i = 0; i < 200; i++) {
      const point = pickIdlePlace({ x: 0, y: 0 }, { x: 500, y: 300 });
      expect(Math.abs(point.x)).toBeLessThanOrEqual(500);
      expect(Math.abs(point.y)).toBeLessThanOrEqual(300);
    }
  });

  it("moves far enough from the last place", () => {
    let at = { x: 0, y: 0 };
    for (let i = 0; i < 200; i++) {
      const next = pickIdlePlace(at, { x: 500, y: 300 });
      expect(Math.hypot(next.x - at.x, next.y - at.y)).toBeGreaterThanOrEqual(IDLE_MIN_STEP);
      at = next;
    }
  });

  it("returns the farthest try when the room is too small for the step", () => {
    const point = pickIdlePlace({ x: 0, y: 0 }, { x: 10, y: 10 }, sequence([0.5, 0.5, 1, 1]));
    expect(point).toEqual({ x: 10, y: 10 });
  });
  it("drifts at the idle speed and never faster than one second per move", () => {
    expect(idleDriftMs({ x: 0, y: 0 }, { x: 0, y: IDLE_SPEED_PX_PER_S * 20 })).toBe(20_000);
    expect(idleDriftMs({ x: 5, y: 5 }, { x: 6, y: 5 })).toBe(1000);
  });
});
