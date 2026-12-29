import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { greeting } from "../../shared/mark/greeting";

import { introduceDay } from "./introduceDay";

const pictures = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock("../../shared/turaif/turaifScene", () => ({ loadImage: pictures.load }));

const animate = vi.fn((_frames: Keyframe[]) => ({}) as Animation);
const seen = vi.fn();
const calls = { done: vi.fn(), landed: vi.fn() };
let day: { end: () => void; play: () => void } | undefined;
const start = async (held = false) => {
  day = introduceDay({ language: "ar", seen })(document, {
    ...calls,
    held,
    place: () => undefined,
  });
  await vi.advanceTimersByTimeAsync(200);
};
const page = () => document.querySelector("[data-day]");
const shown = (name: string) => document.querySelector(`[data-day-${name}]`)?.hasAttribute("data-shown");
const press = (keyCode: number) => {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "keyCode", { value: keyCode });
  document.body.dispatchEvent(event);
  return event;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  pictures.load.mockResolvedValue(document.createElement("canvas"));
  HTMLElement.prototype.animate = animate;
});
afterEach(() => {
  if (page()) {
    day?.end();
  }
  vi.useRealTimers();
});

test("the day goes by with its hours and its words, and Home is built only behind the welcome", async () => {
  await start();
  expect(greeting.getSnapshot()).toBe(true);
  expect(animate).toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(3000);
  expect(document.querySelector("[data-day-clock]")?.textContent).toMatch(/^6:\d\dص$/);
  expect(shown("word")).toBe(true);
  expect(document.querySelector("[data-day-word]")?.textContent).toBe("الفجرصلاتك بالثانية ومواقيت مدينتك.");
  expect(shown("hail")).toBe(false);
  await vi.advanceTimersByTimeAsync(7500);
  expect(document.querySelector("[data-day-word] b")?.textContent).toBe("المغرب");
  expect(calls.landed).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(5700);
  expect(shown("hail")).toBe(true);
  expect(shown("word")).toBe(false);
  expect(seen).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(600);
  expect(calls.landed).toHaveBeenCalledTimes(1);
  expect(calls.done).not.toHaveBeenCalled();
});

test("the first key hurries it to the welcome, the arrows change nothing there, OK opens Home", async () => {
  await start();
  const below = vi.fn();
  document.addEventListener("keydown", below);
  expect(press(39).defaultPrevented).toBe(true);
  expect(animate.mock.lastCall?.[0]).toHaveLength(2);
  expect(shown("hail")).toBe(true);
  await vi.advanceTimersByTimeAsync(600);
  press(40);
  await vi.advanceTimersByTimeAsync(1000);
  expect(page()).not.toBeNull();
  press(13);
  await vi.advanceTimersByTimeAsync(500);
  expect(page()).toBeNull();
  expect(calls.landed).toHaveBeenCalledTimes(1);
  expect(calls.done).toHaveBeenCalledTimes(1);
  expect(greeting.getSnapshot()).toBe(false);
  expect(below).not.toHaveBeenCalled();
  document.removeEventListener("keydown", below);
});

test("two quick keys: Home is built first and only then uncovered", async () => {
  await start();
  press(13);
  press(13);
  expect(calls.landed).toHaveBeenCalledTimes(1);
  expect(calls.done).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(6000);
  expect(calls.done).toHaveBeenCalledTimes(1);
  expect(calls.landed).toHaveBeenCalledTimes(1);
});

test("without its pictures there is Home, and the day another time", async () => {
  pictures.load.mockRejectedValue(new Error("missing"));
  await start();
  await vi.advanceTimersByTimeAsync(6000);
  expect(page()).toBeNull();
  expect(calls.landed).toHaveBeenCalledTimes(1);
  expect(seen).not.toHaveBeenCalled();
});

test("nobody there: it leaves by itself", async () => {
  await start();
  press(13);
  await vi.advanceTimersByTimeAsync(121_000);
  expect(page()).toBeNull();
});
