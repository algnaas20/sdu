import { act, fireEvent, render } from "@testing-library/preact";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { SecondCountdown } from "./SecondCountdown";

const base = Date.UTC(2026, 11, 13);
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(base);
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

test("ticks every second without rerendering its parent", () => {
  const parent = vi.fn(() => <SecondCountdown active target={base + 3600000} />);
  const Parent = parent;
  const view = render(<Parent />);
  expect(view.container.textContent).toBe("01:00:00");
  for (let second = 1; second <= 10; second++) {
    void act(() => void vi.advanceTimersByTime(second === 1 ? 1005 : 1000));
    expect(view.container.textContent).toBe("00:59:" + String(60 - second).padStart(2, "0"));
  }
  expect(parent).toHaveBeenCalledTimes(1);
  view.unmount();
  expect(vi.getTimerCount()).toBe(0);
});

test("pauses while hidden and resumes from actual time without a backlog", () => {
  const view = render(<SecondCountdown active target={base + 60000} />);
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  fireEvent(document, new Event("visibilitychange"));
  expect(vi.getTimerCount()).toBe(0);
  void act(() => void vi.advanceTimersByTime(7000));
  expect(view.container.textContent).toBe("00:01:00");
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  fireEvent(document, new Event("visibilitychange"));
  expect(view.container.textContent).toBe("00:00:53");
  view.rerender(<SecondCountdown active={false} target={base + 60000} />);
  expect(vi.getTimerCount()).toBe(0);
});
