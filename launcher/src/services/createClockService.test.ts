import { afterEach, expect, test, vi } from "vitest";

import { createClockService } from "./createClockService";

afterEach(() => vi.useRealTimers());

test.each([5, 53])("background clock stops publishing and resumes with fresh time, %i s into a minute", (second) => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 11, 24, 17, 0, second));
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
  // Between two minutes nothing is drawn; the next minute is.
  vi.advanceTimersByTime(60000);
  expect(changed).toHaveBeenCalledTimes(2);
  clock.setActive?.(false);
  expect(vi.getTimerCount()).toBe(0);
});
