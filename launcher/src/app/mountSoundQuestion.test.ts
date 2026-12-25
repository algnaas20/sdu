import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { SoundChoice } from "../shared/navigationSound/tones";

import { mountSoundQuestion } from "./mountSoundQuestion";

const KEYS = { UP: 38, DOWN: 40, ENTER: 13, BACK: 10009, ESC: 27 };
let chosen: SoundChoice | null = null;
let question: ReturnType<typeof mountSoundQuestion>;
const options = {
  focusHome: vi.fn(),
  keys: KEYS,
  play: vi.fn(),
  settings: {
    getSnapshot: () => ({ saduSound: chosen }),
    update: vi.fn((next: { saduSound: SoundChoice }) => (chosen = next.saduSound)),
  },
  toast: vi.fn(),
  translate: (key: string) => key,
};
const press = (code: number) => question.handler.keydown(code, { preventDefault: vi.fn() });
const dialog = () => document.querySelector("[data-sound-question]");
const standsOn = () => document.activeElement?.getAttribute("data-key");
const start = () => {
  question = mountSoundQuestion(document, options as unknown as Parameters<typeof mountSoundQuestion>[1]);
  vi.advanceTimersByTime(3000);
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  chosen = null;
  const home = document.createElement("div");
  home.setAttribute("data-home-content", "");
  home.append(Object.assign(document.createElement("button"), { id: "app" }));
  document.body.replaceChildren(home);
});
afterEach(() => {
  question.dispose();
  vi.restoreAllMocks();
  vi.useRealTimers();
  document.body.replaceChildren();
});

test("asks once: up and down go through the sounds, OK keeps the one he stands on", () => {
  start();
  expect(dialog()).not.toBeNull();
  expect(question.handler.isActive()).toBe(true);
  expect(standsOn()).toBe("sadu-sound:pearl");
  vi.advanceTimersByTime(500);
  expect(options.play).toHaveBeenCalledTimes(1);
  // Nowhere to go: the one he stands on is heard again.
  press(KEYS.UP);
  expect(standsOn()).toBe("sadu-sound:pearl");
  expect(options.play).toHaveBeenCalledTimes(2);
  press(KEYS.DOWN);
  press(KEYS.DOWN);
  expect(standsOn()).toBe("sadu-sound:crystal");
  press(KEYS.ENTER);
  expect(chosen).toBe("crystal");
  expect(dialog()).toBeNull();
  expect(question.handler.isActive()).toBe(false);
  expect(options.focusHome).toHaveBeenCalledTimes(1);
  question.dispose();
  start();
  expect(dialog()).toBeNull();
});

test("none is a choice as well", () => {
  start();
  [1, 2, 3, 4, 5, 6].forEach(() => press(KEYS.DOWN));
  expect(standsOn()).toBe("sadu-sound:off");
  press(KEYS.ENTER);
  expect(chosen).toBe("off");
});

test("Back decides nothing: he is asked again at the next start", () => {
  start();
  press(KEYS.BACK);
  expect(dialog()).toBeNull();
  expect(options.settings.update).not.toHaveBeenCalled();
  vi.advanceTimersByTime(60000);
  expect(dialog()).toBeNull();
  question.dispose();
  start();
  expect(dialog()).not.toBeNull();
});

test("Home, which fills itself meanwhile, does not take the remote back", () => {
  start();
  press(KEYS.DOWN);
  document.getElementById("app")?.focus();
  expect(standsOn()).toBe("sadu-sound:harp");
});

test("waits while something else has the screen", () => {
  document.body.classList.add("editing");
  start();
  expect(dialog()).toBeNull();
  document.body.classList.remove("editing");
  vi.advanceTimersByTime(1000);
  expect(dialog()).not.toBeNull();
});
