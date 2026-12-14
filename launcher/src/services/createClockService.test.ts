import { afterEach, expect, test, vi } from "vitest";

import { createClockService } from "./createClockService";

afterEach(() => vi.useRealTimers());

test("background clock stops publishing and resumes with fresh time and a single timer", () => {
  vi.useFakeTimers();
  const clock = createClockService({
    platform: {
      getLocales: () => ["en-GB"],
      getDatePattern: () => "dd/MM/yyyy",
      getTimePattern: () => "HH:mm",
      dateTimeFormat: (locales, options) => new Intl.DateTimeFormat(locales, options),
    },
    now: Date.now,
    timers: window,
  });
  const changed = vi.fn();
  clock.subscribe(changed);
  clock.setActive?.(false);
  clock.start();
  changed.mockClear();
  vi.advanceTimersByTime(60000);
  expect(changed).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
  clock.setActive?.(true);
  expect(clock.getSnapshot()).toBe(Date.now());
  expect(changed).toHaveBeenCalledTimes(1);
  clock.setActive?.(true);
  expect(vi.getTimerCount()).toBe(1);
  vi.advanceTimersByTime(10000);
  expect(changed).toHaveBeenCalledTimes(2);
  clock.setActive?.(false);
  expect(vi.getTimerCount()).toBe(0);
});
