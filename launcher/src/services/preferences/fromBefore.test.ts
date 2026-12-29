import { expect, test } from "vitest";

import { createSettingsService } from "../createSettingsService";

/** What 1.4.0 left on a TV, as far as it matters here. */
const BEFORE = {
  hideDisconnectedHdmi: false,
  home: ["b", "a"],
  saduCity: { country_code: "SA", latitude: 18.2, longitude: 42.5, name: "أبها", timezone: "Asia/Riyadh" },
  saduDockCustomized: true,
  saduGlassClarity: 80,
  saduPrayerAlerts: "all",
  saduSound: "harp",
  saduTeams: [
    { ar: "الاتحاد", en: "Al Ittihad", id: 2276 },
    { ar: "الأهلي", en: "Al Ahli", id: 8346 },
    { ar: "النصر", en: "Al Nassr", id: 817 },
  ],
};
const start = (kept: Map<string, string>) => {
  const service = createSettingsService({
    defaults: {},
    locale: { tempUnit: () => "C", timeFormat: () => "12" },
    speedRange: { MAX: 2, MIN: 0.5 },
    storage: {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    },
    storageKey: "settings",
  } as unknown as Parameters<typeof createSettingsService>[0]);
  service.load();
  return service;
};

test("an update keeps what he chose, turns nothing new on, and tidies the empty plugs once", () => {
  const kept = new Map([["settings", JSON.stringify(BEFORE)]]);
  const first = start(kept).getSnapshot();
  const { hideDisconnectedHdmi, ...chosen } = BEFORE;
  expect(hideDisconnectedHdmi).toBe(false);
  expect(first).toMatchObject({
    ...chosen,
    hideDisconnectedHdmi: true,
    saduGoalAlerts: "off",
    saduGuestWifi: null,
    saduNightCalm: false,
    saduQuranRadio: false,
  });
  // From then on his word counts, at every start.
  start(kept).update({ hideDisconnectedHdmi: false });
  expect(start(kept).getSnapshot()).toMatchObject({ ...chosen, hideDisconnectedHdmi: false });
});
