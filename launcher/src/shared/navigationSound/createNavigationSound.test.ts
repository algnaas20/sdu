import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { createNavigationSound } from "./createNavigationSound";
import type { SoundKind } from "./tones";

const KEYS = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 10009, ESC: 27 };
const heard: { level: number; pan: number; rate: number; seconds: number }[] = [];
let state = "running";
let kind: SoundKind | "off" = "wood";
let sound: ReturnType<typeof createNavigationSound>;

class Loudspeaker {
  sampleRate = 8000;
  destination = {};
  get state() {
    return state;
  }
  suspend = () => ((state = "suspended"), Promise.resolve());
  resume = () => ((state = "running"), Promise.resolve());
  close = () => Promise.resolve();
  createBuffer = (_: number, length: number) => ({ length, getChannelData: () => new Float32Array(length) });
  createGain = () => ({ gain: { value: 1 }, connect: vi.fn() });
  createStereoPanner = () => {
    const side = { pan: { value: 0 }, connect: () => (heard[heard.length - 1].pan = side.pan.value) };
    return side;
  };
  createBufferSource = () => {
    const source = {
      buffer: { length: 0 },
      playbackRate: { value: 1 },
      connect: (gain: { gain: { value: number } }) =>
        heard.push({ level: gain.gain.value, pan: 0, rate: source.playbackRate.value, seconds: 0 }),
      start: () => (heard[heard.length - 1].seconds = source.buffer.length / 8000),
    };
    return source;
  };
}
const key = (code: number, type = "keydown") => window.dispatchEvent(Object.assign(new Event(type), { keyCode: code }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("AudioContext", Loudspeaker);
  heard.length = 0;
  state = "running";
  kind = "wood";
  sound = createNavigationSound(window, KEYS, () => kind);
});
afterEach(() => {
  sound.dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

test("a step sounds with the mark, on its side, higher on the way up", () => {
  key(KEYS.UP);
  sound.moved({ x: window.innerWidth });
  vi.advanceTimersByTime(300);
  key(KEYS.DOWN);
  sound.moved({ x: 0 });
  expect(heard).toHaveLength(2);
  expect(heard[0].pan).toBeCloseTo(0.4);
  expect(heard[1].pan).toBeCloseTo(-0.4);
  expect(heard[0].rate).toBeGreaterThan(1);
  expect(heard[1].rate).toBeLessThan(1);
});

test("a key that leads nowhere and a move nobody made are silent", () => {
  key(KEYS.LEFT);
  expect(heard).toHaveLength(0);
  vi.advanceTimersByTime(1000);
  sound.moved({ x: 10 });
  expect(heard).toHaveLength(0);
});

test("OK is one touch however long it is held, and what opens answers", () => {
  key(KEYS.ENTER);
  key(KEYS.ENTER);
  vi.advanceTimersByTime(20);
  expect(heard).toHaveLength(1);
  sound.moved({ x: 10 });
  expect(heard).toHaveLength(2);
  key(KEYS.ENTER, "keyup");
  key(KEYS.ENTER);
  vi.advanceTimersByTime(20);
  expect(heard).toHaveLength(3);
});

test("silent when turned off, and over the idle card", () => {
  kind = "off";
  key(KEYS.ENTER);
  vi.advanceTimersByTime(20);
  key(KEYS.ENTER, "keyup");
  kind = "glass";
  document.body.append(Object.assign(document.createElement("div"), { id: "fireplace" }));
  key(KEYS.ENTER);
  vi.advanceTimersByTime(20);
  expect(heard).toHaveLength(0);
});

test("the loudspeaker rests when nobody presses, and wakes with the next key", async () => {
  key(KEYS.UP);
  sound.moved({ x: 10 });
  vi.advanceTimersByTime(16000);
  expect(state).toBe("suspended");
  key(KEYS.UP);
  sound.moved({ x: 10 });
  await Promise.resolve();
  await Promise.resolve();
  expect(state).toBe("running");
  expect(heard).toHaveLength(2);
});
