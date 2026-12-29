import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { DEFAULT_SETTINGS } from "../services/preferences/defaults";
import type { SoundChoice } from "../shared/navigationSound/tones";

import { mountSoundQuestion } from "./mountSoundQuestion";
import { isNewTv } from "./Question/firstQuestions";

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

test("OK takes what a pointer stands on, and the arrows go on from there", () => {
  start();
  document.querySelector<HTMLElement>('[data-key="sadu-sound:harp"]')?.focus();
  press(KEYS.DOWN);
  expect(standsOn()).toBe("sadu-sound:crystal");
  document.querySelector<HTMLElement>('[data-key="sadu-sound:star"]')?.focus();
  press(KEYS.ENTER);
  expect(chosen).toBe("star");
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

const newTv = (chosen: Record<string, unknown> = {}) => {
  const kept: Record<string, unknown> = {
    saduCity: null,
    saduSound: null,
    saduTeams: DEFAULT_SETTINGS.saduTeams,
    ...chosen,
  };
  const settings = {
    getSnapshot: () => kept,
    update: vi.fn((next: Record<string, unknown>) => Object.assign(kept, next)),
  };
  document.documentElement.lang = "ar";
  question = mountSoundQuestion(document, { ...options, fresh: true, settings } as unknown as Parameters<
    typeof mountSoundQuestion
  >[1]);
  vi.advanceTimersByTime(3000);
  return kept;
};

test("a new TV asks where he lives and whom he follows first, and then the sound", () => {
  const kept = newTv();
  expect(document.querySelector("[data-city-question]")).not.toBeNull();
  const names = () =>
    Array.from(document.querySelectorAll("button[data-key]")).map((node) => node.getAttribute("data-key"));
  expect(names()).toContain("first-city:riyadh");
  while (standsOn() !== "first-city:جدة") {
    press(KEYS.DOWN);
  }
  expect(options.play).not.toHaveBeenCalled();
  press(KEYS.ENTER);
  expect(kept.saduCity).toMatchObject({ name: "جدة" });
  expect(standsOn()).toBe("first-team:929");
  press(KEYS.BACK);
  expect(document.querySelector("[data-city-question]")).not.toBeNull();
  press(KEYS.ENTER);
  press(KEYS.DOWN);
  press(KEYS.ENTER);
  expect(kept.saduTeams).toEqual([{ ar: "النصر", en: "Al Nassr", id: 817 }]);
  expect(dialog()).not.toBeNull();
  press(KEYS.ENTER);
  expect(kept.saduSound).toBe("pearl");
  expect(dialog()).toBeNull();
});

test("what is not on the list is chosen at its own place, after the last question", () => {
  newTv();
  const opened = vi.fn();
  window.addEventListener("sadu-settings-at", opened);
  while (standsOn() !== "first-city:other") {
    press(KEYS.DOWN);
  }
  press(KEYS.ENTER);
  press(KEYS.ENTER);
  expect(opened).not.toHaveBeenCalled();
  press(KEYS.ENTER);
  expect(opened).toHaveBeenCalledOnce();
  window.removeEventListener("sadu-settings-at", opened);
});

test("only a TV that started with nothing of him is new, and it stays new until he has answered", () => {
  const kept: Record<string, string> = {};
  const storage = {
    getItem: (key: string) => kept[key] ?? null,
    setItem: (key: string, value: string) => {
      kept[key] = value;
    },
  };
  expect(isNewTv(storage, "settings")).toBe(true);
  // The first start has written its settings, and he pressed Back.
  kept.settings = '{"saduSound":null,"saduTidied":true}';
  expect(isNewTv(storage, "settings")).toBe(true);
});

test("who comes with an update is not asked for city and teams, at no start after it either", () => {
  const kept: Record<string, string> = { settings: '{"saduSound":null}' };
  const storage = {
    getItem: (key: string) => kept[key] ?? null,
    setItem: (key: string, value: string) => {
      kept[key] = value;
    },
  };
  expect(isNewTv(storage, "settings")).toBe(false);
  kept.settings = '{"saduSound":null,"saduTidied":true}';
  expect(isNewTv(storage, "settings")).toBe(false);
});

test("what he chose by himself or took from another TV is not asked", () => {
  newTv({ saduCity: { name: "أبها" }, saduTeams: [{ ar: "الاتحاد", en: "Al Ittihad", id: 2276 }] });
  expect(dialog()).not.toBeNull();
  expect(document.querySelector("[data-city-question]")).toBeNull();
  question.dispose();
  newTv({ saduCity: { name: "أبها" } });
  expect(document.querySelector("[data-team-question]")).not.toBeNull();
});

test("a slow start: before Home there are no words, and he is asked as soon as there are", () => {
  const home = document.querySelector("[data-home-content]") as HTMLElement;
  home.remove();
  let words = false;
  const translate = (key: string) => {
    if (!words) {
      throw new Error("no words yet");
    }
    return key;
  };
  question = mountSoundQuestion(document, { ...options, translate } as unknown as Parameters<
    typeof mountSoundQuestion
  >[1]);
  vi.advanceTimersByTime(20_000);
  expect(dialog()).toBeNull();
  words = true;
  document.body.append(home);
  vi.advanceTimersByTime(1000);
  expect(dialog()).not.toBeNull();
});
