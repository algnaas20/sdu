import { act, render } from "@testing-library/preact";
import { afterEach, expect, test, vi } from "vitest";

import { MatchKickoff } from "./MatchKickoff";

const NOW = Date.parse("2026-12-13T08:00:00+03:00");
const DAY = 86400000;
afterEach(() => vi.useRealTimers());

test("idle countdown advances each second without a parent clock update and releases its timer", () => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  const view = render(
    <MatchKickoff date={new Date(NOW + 3 * 3600000).toISOString()} now={NOW} active layout="stacked" />,
  );
  expect(view.container.textContent).toBe("03:00:00");
  void act(() => void vi.advanceTimersByTime(1005));
  expect(view.container.textContent).toBe("02:59:59");
  expect(view.container.querySelector("time")).toBeNull();
  view.unmount();
  expect(vi.getTimerCount()).toBe(0);
});

test.each([
  { offset: DAY, text: "24:00:00", countdown: true },
  { offset: DAY + 1, text: "الاثنين", countdown: false },
  { offset: 7 * DAY - 1, text: "الأحد", countdown: false },
  { offset: 7 * DAY, text: "20/12", countdown: false },
])("shared Home/idle boundary at $offset ms", ({ offset, text, countdown }) => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  const view = render(<MatchKickoff date={new Date(NOW + offset).toISOString()} now={NOW} active />);
  expect(view.container.textContent?.replace(/[\u200e\u200f]/g, "")).toContain(text);
  expect(!!view.container.querySelector("[data-match-countdown]")).toBe(countdown);
});

test("invalid schedule data does not create a countdown", () => {
  const view = render(<MatchKickoff date="invalid" now={NOW} active />);
  expect(view.container.textContent).toBe("—");
  expect(view.container.querySelector("[data-match-countdown]")).toBeNull();
});
