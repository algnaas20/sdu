import { describe, expect, test } from "vitest";

import { momentKey, moonAge, type TuraifDay, turaifMoment } from "./turaifTimeline";

const at = (hour: number, minute = 0) => Date.UTC(2026, 11, 24, hour, minute);
const day: TuraifDay = {
  fajr: at(5, 10),
  sunrise: at(6, 34),
  dhuhr: at(11, 54),
  asr: at(14, 55),
  maghrib: at(17, 13),
  isha: at(18, 43),
};

describe("turaifMoment", () => {
  test.each([
    ["after midnight", at(1), "night"],
    ["at sunrise", at(6, 50), "sunrise"],
    ["at Dhuhr", at(12), "noon"],
    ["at Asr", at(15, 20), "asr"],
    ["at Maghrib", at(17, 10), "sunset"],
    ["late evening", at(22), "night"],
  ])("%s", (_name, now, scene) => {
    const moment = turaifMoment(now, day);
    expect(moment.from).toBe(scene);
    expect(moment.mix).toBe(0);
  });

  test("the sun is up only between sunrise and Maghrib, highest near noon", () => {
    expect(turaifMoment(at(6, 30), day).sun).toBeNull();
    expect(turaifMoment(at(17, 20), day).sun).toBeNull();
    const morning = turaifMoment(at(7, 30), day).sun;
    const noon = turaifMoment(at(11, 54), day).sun;
    expect(morning && noon && noon.y < morning.y && noon.x < morning.x).toBe(true);
  });

  test("the moon keeps one unbroken path over midnight, and never shares the sky with a high sun", () => {
    const before = turaifMoment(at(23, 59), day).moon;
    const after = turaifMoment(at(0, 1), day).moon;
    expect(Math.abs((before?.x ?? 0) - (after?.x ?? 999))).toBeLessThan(5);
    expect(turaifMoment(at(12), day).moon).toBeNull();
  });

  test("a still sky keeps its key, so nothing is drawn again", () => {
    const night = { ...turaifMoment(at(22), day), moon: null };
    const later = { ...turaifMoment(at(22, 1), day), moon: null };
    expect(momentKey(night, 15)).toBe(momentKey(later, 15));
  });
});

test("the moon is full in the middle of the Hijri month and never fully gone", () => {
  expect(moonAge(15)).toBeCloseTo(0.49, 1);
  expect(moonAge(1)).toBeGreaterThan(0.05);
  expect(moonAge(30)).toBeLessThan(0.95);
});
