import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { createQuranRadio, STATIONS } from "./quranRadio";
import type { RadioWord } from "./radioPlayer";

const player = { mute: vi.fn(), start: vi.fn(), stop: vi.fn() };
let say: (word: RadioWord) => void = () => {};
const make = () =>
  createQuranRadio((tell) => {
    say = tell;
    return player;
  });

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
});
afterEach(() => vi.useRealTimers());

test("one press plays, the next one stops", () => {
  const radio = make();
  radio.toggle();
  expect(radio.getSnapshot()).toBe("waiting");
  say("playing");
  expect(radio.getSnapshot()).toBe("on");
  radio.toggle();
  expect(radio.getSnapshot()).toBe("off");
  expect(player.stop).toHaveBeenCalled();
  // What the player still says afterwards wakes nothing.
  say("broken");
  say("playing");
  vi.advanceTimersByTime(60_000);
  expect(radio.getSnapshot()).toBe("off");
  expect(player.start).toHaveBeenCalledOnce();
});

test("a stream that breaks is asked for again, by turns with the other one, and not for ever", () => {
  const radio = make();
  radio.toggle();
  [1000, 3000, 8000].forEach((wait) => {
    say("broken");
    expect(radio.getSnapshot()).toBe("waiting");
    vi.advanceTimersByTime(wait);
  });
  expect(player.start.mock.calls.map((call) => call[0] as string)).toEqual([...STATIONS, ...STATIONS]);
  say("broken");
  expect(radio.getSnapshot()).toBe("failed");
  radio.toggle();
  expect(radio.getSnapshot()).toBe("waiting");
});

test("one that stands still is asked for again, and one that goes on by itself is not", () => {
  const radio = make();
  radio.toggle();
  say("playing");
  say("stuck");
  vi.advanceTimersByTime(5000);
  say("playing");
  vi.advanceTimersByTime(60_000);
  expect(player.start).toHaveBeenCalledOnce();
  say("stuck");
  vi.advanceTimersByTime(16_000);
  expect(player.start).toHaveBeenCalledTimes(2);
});

test("silent while somebody calls to prayer", () => {
  const radio = make();
  radio.toggle();
  const speak = radio.hush();
  expect(player.mute).toHaveBeenLastCalledWith(true);
  speak();
  speak();
  expect(player.mute).toHaveBeenLastCalledWith(false);
});
