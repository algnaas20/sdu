import { expect, test } from "vitest";

import {
  bezierToCss,
  type CameraLeg,
  continueEasing,
  DEFAULT_EASING,
  legState,
  parseBezier,
  sampleBezier,
} from "./cameraMotion";

test("parses and prints cubic-bezier easing", () => {
  expect(parseBezier(" cubic-bezier(0.25, 0.1, 0.25, 1)")).toEqual(DEFAULT_EASING);
  expect(parseBezier("ease")).toBeUndefined();
  expect(bezierToCss({ x1: 0.25, y1: 0.123456, x2: 0.25, y2: 1 })).toBe("cubic-bezier(0.25,0.1235,0.25,1)");
});

test("bezier samples start at 0, end at 1 and grow monotonically", () => {
  let last = -1;
  for (let i = 0; i <= 20; i++) {
    const { value } = sampleBezier(DEFAULT_EASING, i / 20);
    expect(value).toBeGreaterThanOrEqual(last - 1e-9);
    last = value;
  }
  expect(sampleBezier(DEFAULT_EASING, 0).value).toBeCloseTo(0, 6);
  expect(sampleBezier(DEFAULT_EASING, 1).value).toBeCloseTo(1, 6);
  // Initial slope of (0.25, 0.1) is 0.1 / 0.25.
  expect(sampleBezier(DEFAULT_EASING, 0).rate).toBeCloseTo(0.4, 3);
});

test("leg state is at rest after the leg ends", () => {
  const leg: CameraLeg = { from: 0, to: -300, start: 100, duration: 500, easing: DEFAULT_EASING };
  expect(legState(leg, 700)).toEqual({ y: -300, v: 0 });
  expect(legState(leg, 100).y).toBeCloseTo(0, 6);
  const mid = legState(leg, 350);
  expect(mid.y).toBeLessThan(0);
  expect(mid.y).toBeGreaterThan(-300);
  expect(mid.v).toBeLessThan(0);
});

test("retargeting keeps position and velocity continuous", () => {
  const first: CameraLeg = { from: 0, to: -300, start: 0, duration: 520, easing: DEFAULT_EASING };
  const now = 120;
  const state = legState(first, now);
  const target = -600;
  const duration = 520;
  const easing = continueEasing(DEFAULT_EASING, state.v, target - state.y, duration);
  const second: CameraLeg = { from: state.y, to: target, start: now, duration, easing };
  const after = legState(second, now);
  expect(after.y).toBeCloseTo(state.y, 6);
  expect(after.v).toBeCloseTo(state.v, 4);
  expect(legState(second, now + duration)).toEqual({ y: target, v: 0 });
});

test("reversal keeps the current direction briefly and the slope is clamped", () => {
  const reversed = continueEasing(DEFAULT_EASING, -2, 100, 520);
  expect(reversed.y1).toBeCloseTo(-0.25, 6);
  const fast = continueEasing(DEFAULT_EASING, 100, 10, 520);
  expect(fast.y1).toBeCloseTo(0.75, 6);
  expect(continueEasing(DEFAULT_EASING, 0, 100, 520)).toBe(DEFAULT_EASING);
});
