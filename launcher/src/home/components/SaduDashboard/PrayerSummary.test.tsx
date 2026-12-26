import { beforeEach, expect, it, vi } from "vitest";

import { renderWithEnglish as render } from "../../../test/renderWithEnglish";

import { setSaduCity } from "./dashboardData";
import { PrayerSummary } from "./PrayerSummary";

vi.mock("../../../shared/turaif/GlassSurface/GlassSurface", () => ({ GlassSurface: () => null }));
beforeEach(() => {
  vi.useFakeTimers({ now: Date.UTC(2026, 11, 26, 9) });
  setSaduCity(null);
});

it("lists the times of the day and leaves an old city's times at once", () => {
  const view = render(<PrayerSummary active tall />);
  const riyadh = view.container.textContent;
  expect(view.container.querySelectorAll("[data-state]")).toHaveLength(6);
  setSaduCity({ name: "x", latitude: 24.7, longitude: -103.2, timezone: "Asia/Riyadh" });
  view.rerender(<PrayerSummary active tall />);
  const away = view.container.textContent;
  expect(away).not.toBe(riyadh);
  setSaduCity(null);
  view.rerender(<PrayerSummary active tall />);
  expect(view.container.textContent).toBe(riyadh);
});
