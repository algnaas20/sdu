import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { quranRadio } from "../shared/ownTiles/quranRadio";

import { mountOwnButtons, TV_DARK } from "./mountOwnButtons";

const KEYS = { BACK: 10009, ENTER: 13, ESC: 27 };
let kept: Record<string, unknown> = {};
let changed = () => {};
let hidden = false;
const options = {
  focusHome: vi.fn(),
  keys: KEYS,
  refresh: vi.fn(),
  resting: vi.fn(() => false),
  settings: {
    getSnapshot: () => kept,
    subscribe: (listener: () => void) => {
      changed = listener;
      return () => {};
    },
  },
  toast: vi.fn(),
  translate: (key: string) => key,
};
let own: ReturnType<typeof mountOwnButtons>;
const code = () => document.querySelector("[data-guest-code]");
const see = (now: boolean) => {
  hidden = !now;
  document.dispatchEvent(new Event("visibilitychange"));
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  hidden = false;
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "pause").mockReturnValue(undefined);
  vi.spyOn(HTMLMediaElement.prototype, "load").mockReturnValue(undefined);
  kept = { saduGuestWifi: { name: "Guests", password: "welcome-home" }, saduQuranRadio: true };
  own = mountOwnButtons(document, options as unknown as Parameters<typeof mountOwnButtons>[1]);
});
afterEach(() => {
  own.dispose();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

test("the guests' button shows the code with its words, and Back closes it", () => {
  own.open("sdu:guests");
  expect(code()?.querySelector("svg path")).not.toBeNull();
  expect(code()?.textContent).toContain("Guests");
  expect(code()?.textContent).toContain("welcome-home");
  expect(own.handler.isActive()).toBe(true);
  own.handler.keydown(KEYS.BACK, { preventDefault: vi.fn() });
  expect(code()).toBeNull();
  expect(own.handler.isActive()).toBe(false);
  expect(options.focusHome).toHaveBeenCalledOnce();
});

test("the radio ends under another app, and goes on under the TV's own idle card", () => {
  own.open("sdu:quran");
  see(false);
  vi.advanceTimersByTime(2000);
  expect(quranRadio.getSnapshot()).toBe("off");
  see(true);
  own.open("sdu:quran");
  options.resting.mockReturnValue(true);
  see(false);
  vi.advanceTimersByTime(2000);
  expect(quranRadio.getSnapshot()).toBe("waiting");
});

test("a button that was turned off or on changes the list of apps", () => {
  own.open("sdu:quran");
  kept = { ...kept, saduQuranRadio: false };
  changed();
  expect(options.refresh).toHaveBeenCalledOnce();
  expect(quranRadio.getSnapshot()).toBe("off");
  changed();
  expect(options.refresh).toHaveBeenCalledOnce();
});

test("the radio ends when the screen goes off under the idle card", () => {
  own.open("sdu:quran");
  options.resting.mockReturnValue(true);
  see(false);
  vi.advanceTimersByTime(2000);
  window.dispatchEvent(new Event(TV_DARK));
  expect(quranRadio.getSnapshot()).toBe("off");
  vi.advanceTimersByTime(60_000);
  expect(quranRadio.getSnapshot()).toBe("off");
});
