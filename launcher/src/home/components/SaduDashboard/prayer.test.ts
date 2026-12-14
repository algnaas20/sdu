import { describe, expect, it } from "vitest";

import { createPrayer, prayer, prayerMethod, RIYADH, zoneOffset } from "./prayer";

// Riyadh output recorded from the Riyadh-only calculator before it took a city (2026-12-13).
const RIYADH_BEFORE = [
  [2026, 1, 15, [1768443420000, 1768448400000, 1768467840000, 1768478700000, 1768487160000, 1768492560000]],
  [2026, 3, 1, [1772330280000, 1772334960000, 1772356020000, 1772367960000, 1772376960000, 1772384160000]],
  [2026, 6, 21, [1782001980000, 1782007500000, 1782032160000, 1782044160000, 1782056700000, 1782062100000]],
  [2026, 12, 13, [1797127500000, 1797132540000, 1797151680000, 1797162360000, 1797170760000, 1797176160000]],
] as const;

describe("prayer", () => {
  it("keeps Riyadh times identical to the previous calculator", () => {
    for (const [y, m, d, times] of RIYADH_BEFORE) {
      expect(prayer.day(y, m, d).map((entry) => entry.at)).toEqual(times);
    }
    expect(prayer.next(Date.parse("2026-12-13T19:00:00+03:00"))?.at).toBe(1797213960000);
  });

  it("moves with the city's longitude and follows daylight saving", () => {
    const jeddah = createPrayer({ latitude: 21.49012, longitude: 39.18624, timezone: "Asia/Riyadh", country: "SA" });
    const shift = (jeddah.day(2026, 12, 13)[2].at - prayer.day(2026, 12, 13)[2].at) / 60000;
    expect(shift).toBeGreaterThan(28);
    expect(shift).toBeLessThan(32);
    expect(zoneOffset("Europe/London", Date.UTC(2026, 5, 21, 12))).toBe(3600000);
    expect(zoneOffset("Europe/London", Date.UTC(2026, 0, 15, 12))).toBe(0);
    const london = createPrayer({ latitude: 51.5072, longitude: -0.1276, timezone: "Europe/London", country: "GB" });
    const june = london.day(2026, 6, 21);
    expect(june.every((entry) => Number.isFinite(entry.at))).toBe(true);
    // Dhuhr in London summer time is close to 13:02 local (12:02 UTC).
    const dhuhr = new Date(june[2].at);
    expect(dhuhr.getUTCHours()).toBe(12);
  });

  it("finds the previous prayer, yesterday's Isha before Fajr", () => {
    const riyadh = createPrayer(RIYADH);
    const [fajr, , dhuhr] = riyadh.day(2026, 12, 13);
    expect(riyadh.previous(dhuhr.at + 60000)?.name).toBe(dhuhr.name);
    const before = riyadh.previous(fajr.at - 60000);
    expect(before?.name).toBe(riyadh.day(2026, 12, 12)[5].name);
    expect(before?.at).toBe(riyadh.day(2026, 12, 12)[5].at);
  });

  it("stays finite in polar day", () => {
    const tromso = createPrayer({ latitude: 69.65, longitude: 18.96, timezone: "Europe/Oslo", country: "NO" });
    expect(tromso.day(2026, 6, 21).every((entry) => Number.isFinite(entry.at))).toBe(true);
    expect(tromso.next(Date.UTC(2026, 5, 21, 10))).not.toBeNull();
  });

  it("chooses the published method by country", () => {
    expect(prayerMethod("SA").fajr).toBe(18.5);
    expect(prayerMethod("kw").isha).toEqual({ angle: 17.5 });
    expect(prayerMethod(undefined).fajr).toBe(18);
  });
});
