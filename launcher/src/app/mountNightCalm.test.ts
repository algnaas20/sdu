import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { mountNightCalm } from "./mountNightCalm";

const AT = Date.parse("2026-12-29T12:00:00+03:00");
const HOUR = 3_600_000;
let wanted = true;
let changed = () => {};
let dispose = () => {};
const settings = {
  getSnapshot: () => ({ saduNightCalm: wanted }),
  subscribe: (listener: () => void) => {
    changed = listener;
    return () => {};
  },
};
const calm = () => document.querySelector<HTMLElement>("[data-night-calm]")?.hidden === false;
const start = () => {
  dispose = mountNightCalm(document, settings as unknown as Parameters<typeof mountNightCalm>[1]);
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(AT);
  wanted = true;
});
afterEach(() => {
  dispose();
  vi.useRealTimers();
});

test("comes by itself at ten in the evening and goes with the dawn prayer", () => {
  start();
  expect(calm()).toBe(false);
  vi.advanceTimersByTime(9.9 * HOUR);
  expect(calm()).toBe(false);
  vi.advanceTimersByTime(0.2 * HOUR);
  expect(calm()).toBe(true);
  // Dawn in Riyadh at the end of December: a little after five.
  vi.advanceTimersByTime(6.8 * HOUR);
  expect(calm()).toBe(true);
  vi.advanceTimersByTime(0.8 * HOUR);
  expect(calm()).toBe(false);
});

test("is there or not as soon as he says so", () => {
  vi.setSystemTime(AT + 11 * HOUR);
  wanted = false;
  start();
  expect(calm()).toBe(false);
  wanted = true;
  changed();
  expect(calm()).toBe(true);
});
