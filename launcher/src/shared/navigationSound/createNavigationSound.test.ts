import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { createNavigationSound } from "./createNavigationSound";
import { type SoundChoice } from "./tones";

const KEYS = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 10009, ESC: 27 };
const heard: { level: number; rate: number; seconds: number }[] = [];
let state = "running";
let chosen: SoundChoice | null = "harp";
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
  createBufferSource = () => {
    const source = {
      buffer: { length: 0 },
      playbackRate: { value: 1 },
      connect: (gain: { gain: { value: number } }) =>
        heard.push({ level: gain.gain.value, rate: source.playbackRate.value, seconds: 0 }),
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
  chosen = "harp";
  sound = createNavigationSound(window, KEYS, () => chosen);
});
afterEach(() => {
  sound.dispose();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

test("every key sounds the same, whichever it is and wherever the mark goes", () => {
  [KEYS.UP, KEYS.DOWN, KEYS.LEFT, KEYS.RIGHT, KEYS.BACK].forEach((code) => {
    key(code);
    sound.moved();
    vi.advanceTimersByTime(300);
  });
  key(KEYS.ENTER);
  vi.advanceTimersByTime(20);
  expect(heard).toHaveLength(6);
  heard.forEach((one) => expect(one).toEqual(heard[0]));
});

test("a key that leads nowhere and a move nobody made are silent", () => {
  key(KEYS.LEFT);
  expect(heard).toHaveLength(0);
  vi.advanceTimersByTime(1000);
  sound.moved();
  expect(heard).toHaveLength(0);
});

test("OK is one touch however long it is held, and what opens adds no second one", () => {
  key(KEYS.ENTER);
  key(KEYS.ENTER);
  vi.advanceTimersByTime(20);
  expect(heard).toHaveLength(1);
  sound.moved();
  expect(heard).toHaveLength(1);
  key(KEYS.ENTER, "keyup");
  key(KEYS.ENTER);
  vi.advanceTimersByTime(20);
  expect(heard).toHaveLength(2);
});

test("silent when turned off, and over the idle card", () => {
  chosen = "off";
  key(KEYS.ENTER);
  vi.advanceTimersByTime(20);
  key(KEYS.ENTER, "keyup");
  chosen = "star";
  document.body.append(Object.assign(document.createElement("div"), { id: "fireplace" }));
  key(KEYS.ENTER);
  vi.advanceTimersByTime(20);
  expect(heard).toHaveLength(0);
});

test("silent until he has been asked, but each choice is heard where the remote stands on it", () => {
  chosen = null;
  const choice = (name: string) => {
    const button = Object.assign(document.createElement("button"), { textContent: name });
    button.setAttribute("data-key", "sadu-sound:" + name);
    document.body.append(button);
    return button;
  };
  const [star, off] = [choice("star"), choice("off")];
  const step = (to: HTMLElement) => {
    key(KEYS.DOWN);
    to.focus();
    sound.moved();
    vi.advanceTimersByTime(300);
  };
  key(KEYS.DOWN);
  sound.moved();
  expect(heard).toHaveLength(0);
  step(star);
  expect(heard).toHaveLength(1);
  step(off);
  expect(heard).toHaveLength(1);
  star.focus();
  sound.play();
  expect(heard).toHaveLength(2);
});

test("the loudspeaker opened ahead is let go again before the first key", () => {
  state = "suspended";
  vi.advanceTimersByTime(6000);
  state = "running";
  vi.advanceTimersByTime(300);
  expect(state).toBe("suspended");
});

test("the loudspeaker rests when nobody presses, and wakes with the next key", async () => {
  key(KEYS.UP);
  sound.moved();
  vi.advanceTimersByTime(16000);
  expect(state).toBe("suspended");
  key(KEYS.UP);
  sound.moved();
  await Promise.resolve();
  await Promise.resolve();
  expect(state).toBe("running");
  expect(heard).toHaveLength(2);
});
