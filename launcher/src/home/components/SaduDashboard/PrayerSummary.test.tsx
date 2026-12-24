import { act } from "@testing-library/preact";
import { afterEach, expect, test, vi } from "vitest";

import { renderWithEnglish } from "../../../test/renderWithEnglish";

import { setHijriRule } from "./hijri";
import { PrayerSummary } from "./PrayerSummary";

const base = Date.UTC(2026, 11, 13);
let fasting: { at: number; kind: "iftar" | "imsak" } | undefined;
vi.mock("./dashboardData", () => ({
  fastingNow: () => fasting,
  formatTime: () => "5:05",
  getPrayers: () => [
    { name: "Fajr", at: Date.UTC(2026, 11, 13, 0, 0, 2), prayer: true },
    { name: "Dhuhr", at: Date.UTC(2026, 11, 13, 1), prayer: true },
  ],
  previousPrayer: () => ({ name: "Isha", at: Date.UTC(2026, 11, 12, 17) }),
  nextPrayer: (now: number) =>
    now < Date.UTC(2026, 11, 13, 0, 0, 2)
      ? { name: "Fajr", at: Date.UTC(2026, 11, 13, 0, 0, 2) }
      : { name: "Dhuhr", at: Date.UTC(2026, 11, 13, 1) },
}));
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

test("advances to the next prayer at the deadline without waiting for the general clock", () => {
  vi.useFakeTimers();
  vi.setSystemTime(base);
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  const view = renderWithEnglish(<PrayerSummary active />);
  expect(view.container.textContent).toContain("Fajr");
  void act(() => void vi.advanceTimersByTime(2005));
  expect(view.container.textContent).toContain("Dhuhr");
  expect(view.container.querySelector("[data-prayer-countdown]")?.textContent).toBe("00:59:58");
  // The step for the next prayer is marked; the passed one is not.
  expect(view.container.querySelector('[data-state="next"]')?.textContent).toBe("Dhuhr");
  expect(view.container.querySelector('[data-state="passed"]')?.textContent).toBe("Fajr");
});

test("Ramadan announced while the card is on screen brings its line at once", () => {
  vi.useFakeTimers();
  vi.setSystemTime(base);
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  const view = renderWithEnglish(<PrayerSummary active />);
  expect(view.container.querySelector("[data-fasting]")).toBeNull();
  fasting = { at: base + 5 * 3600 * 1000, kind: "imsak" };
  void act(() => void vi.advanceTimersByTime(1000));
  expect(view.container.querySelector("[data-fasting]")).toBeNull();
  setHijriRule({});
  void act(() => void vi.advanceTimersByTime(1000));
  expect(view.container.querySelector("[data-fasting=imsak]")).not.toBeNull();
  fasting = undefined;
});
