import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { greeting as covered } from "../shared/mark/greeting";

import { AWAY_MS, CALM_AFTER_MS, dotAt, mountWelcome, SLEPT_MS, TV_OFF, TV_ON } from "./mountWelcome";

const HOUR = 60 * 60 * 1000;
let time = 0;
let dispose: (() => void) | undefined;
const animate = vi.fn(() => ({}) as Animation);
const home = vi.fn();
const start = (more: Partial<Parameters<typeof mountWelcome>[1]> = {}) => {
  dispose?.();
  dispose = mountWelcome(document, {
    now: () => time,
    place: () => undefined,
    start: home,
    version: "2.0.0",
    wanted: () => true,
    ...more,
  });
};
const greeting = () => document.querySelectorAll("[data-welcome]").length;
/** Every frame says that it came 300 ms after the last one. */
const drawSlowly = () => {
  const draw = window.requestAnimationFrame.bind(window);
  let at = 0;
  return vi.spyOn(window, "requestAnimationFrame").mockImplementation((then) =>
    draw(() => {
      at += 300;
      then(at);
    }),
  );
};

beforeEach(() => {
  vi.useFakeTimers();
  time = 1_800_000_000_000;
  localStorage.clear();
  home.mockClear();
  HTMLElement.prototype.animate = animate;
});
afterEach(() => {
  dispose?.();
  dispose = undefined;
  vi.useRealTimers();
});

test("greets at the first start, goes by itself, and not again within the evening", () => {
  start();
  expect(greeting()).toBe(1);
  vi.advanceTimersByTime(8000);
  expect(greeting()).toBe(0);
  time += AWAY_MS - 1;
  start();
  expect(greeting()).toBe(0);
  time += AWAY_MS;
  start();
  expect(greeting()).toBe(1);
});

test("a new version greets", () => {
  start();
  start({ version: "2.0.1" });
  expect(greeting()).toBe(1);
});

test("any key ends it and opens nothing", () => {
  const below = vi.fn();
  document.addEventListener("keydown", below);
  start();
  const key = new KeyboardEvent("keydown", { bubbles: true, cancelable: true });
  document.body.dispatchEvent(key);
  expect(below).not.toHaveBeenCalled();
  expect(key.defaultPrevented).toBe(true);
  vi.advanceTimersByTime(500);
  expect(greeting()).toBe(0);
  document.body.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true }));
  expect(below).toHaveBeenCalledTimes(1);
  document.removeEventListener("keydown", below);
});

test("the TV was switched on: greets once, also when the page finds out by its clock", () => {
  start();
  vi.advanceTimersByTime(8000);
  window.dispatchEvent(new Event(TV_ON));
  window.dispatchEvent(new Event(TV_ON));
  expect(greeting()).toBe(1);
  vi.advanceTimersByTime(8000);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(greeting()).toBe(0);
  time += SLEPT_MS + HOUR;
  document.dispatchEvent(new Event("visibilitychange"));
  expect(greeting()).toBe(1);
});

test("the cameras come only when the TV draws Home evenly, and a new greeting takes them away again", () => {
  start();
  expect(covered.getSnapshot()).toBe(true);
  // A slow TV: the page is through with the greeting, the screen still shows it.
  const frames = drawSlowly();
  document.body.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true }));
  vi.advanceTimersByTime(1000);
  expect(greeting()).toBe(0);
  expect(covered.getSnapshot()).toBe(true);
  window.dispatchEvent(new Event(TV_ON));
  expect(greeting()).toBe(1);
  vi.advanceTimersByTime(CALM_AFTER_MS - 500);
  expect(covered.getSnapshot()).toBe(true);
  frames.mockRestore();
  document.body.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true }));
  vi.advanceTimersByTime(800);
  expect(greeting()).toBe(0);
  expect(covered.getSnapshot()).toBe(false);
});

test("a TV that never draws evenly gets its cameras all the same", () => {
  const frames = drawSlowly();
  start();
  document.body.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true }));
  vi.advanceTimersByTime(500 + CALM_AFTER_MS);
  expect(covered.getSnapshot()).toBe(false);
  frames.mockRestore();
});

test("nothing while something else has the screen", () => {
  start({ wanted: () => false });
  expect(greeting()).toBe(0);
});

test("the dot starts over the first tooth and ends in the noon", () => {
  expect(dotAt(0)).toMatchObject({ x: 936, y: -80, turn: -450 });
  const last = dotAt(2150);
  expect(last.x).toBeCloseTo(0);
  expect(last.y).toBeCloseTo(0);
  expect(last.turn).toBeCloseTo(0);
});

test("Home is built behind the finished name, or at once when nothing greets or a key hurries", () => {
  start();
  vi.advanceTimersByTime(2000);
  expect(home).not.toHaveBeenCalled();
  vi.advanceTimersByTime(6000);
  expect(home).toHaveBeenCalledTimes(1);

  start();
  expect(greeting()).toBe(0);
  expect(home).toHaveBeenCalledTimes(2);

  localStorage.clear();
  start();
  expect(home).toHaveBeenCalledTimes(2);
  document.body.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true }));
  expect(home).toHaveBeenCalledTimes(3);
  window.dispatchEvent(new Event(TV_ON));
  vi.advanceTimersByTime(9000);
  expect(home).toHaveBeenCalledTimes(3);
});

test("the ground is laid when the screen goes off, plays when it comes on, and goes when that was not it", () => {
  start();
  vi.advanceTimersByTime(8000);
  window.dispatchEvent(new Event(TV_OFF));
  vi.advanceTimersByTime(60_000);
  expect(greeting()).toBe(1);
  document.dispatchEvent(new Event("visibilitychange"));
  window.dispatchEvent(new Event(TV_ON));
  vi.advanceTimersByTime(2000);
  expect(greeting()).toBe(1);
  vi.advanceTimersByTime(6000);
  expect(greeting()).toBe(0);

  window.dispatchEvent(new Event(TV_OFF));
  document.dispatchEvent(new Event("visibilitychange"));
  vi.advanceTimersByTime(1000);
  expect(greeting()).toBe(0);
});

test("on a new TV the day plays instead of the first greeting, and only that once", () => {
  const introduce = vi.fn((_document: Document, { done, landed }: { done: () => void; landed: () => void }) => {
    landed();
    done();
    return { end: vi.fn(), play: vi.fn() };
  });
  start({ introduce });
  expect(introduce).toHaveBeenCalledTimes(1);
  expect(greeting()).toBe(0);
  expect(home).toHaveBeenCalledTimes(1);
});

test("whatever goes wrong with it, Home comes", () => {
  start({
    introduce: () => {
      throw new Error("no words");
    },
  });
  expect(greeting()).toBe(0);
  expect(home).toHaveBeenCalledTimes(1);
  expect(() => vi.runOnlyPendingTimers()).toThrow("no words");
});
