import { expect, test } from "vitest";

import { nextFasting } from "./fasting";
import type { PrayerTime } from "./prayer";

const day = (date: number): PrayerTime[] =>
  [5, 6, 12, 15, 18, 20].map((hour, index) => ({ at: Date.UTC(2027, 1, date, hour), name: "", prayer: index !== 1 }));
const ramadanFrom = (first: number, last: number) => (at: number) => {
  const date = new Date(at).getUTCDate();
  return date >= first && date <= last;
};
const at = (date: number, hour: number) => Date.UTC(2027, 1, date, hour);

test("the day waits for iftar, the night for imsak", () => {
  const during = ramadanFrom(8, 20);
  expect(nextFasting(at(10, 13), day(10), day(11), during)).toEqual({ at: at(10, 18), kind: "iftar" });
  expect(nextFasting(at(10, 19), day(10), day(11), during)).toEqual({ at: at(11, 5), kind: "imsak" });
  expect(nextFasting(at(10, 2), day(10), day(11), during)).toEqual({ at: at(10, 5), kind: "imsak" });
});

test("it starts on the eve of the first day and ends with the last iftar", () => {
  const month = ramadanFrom(10, 12);
  expect(nextFasting(at(9, 13), day(9), day(10), month)).toBeUndefined();
  expect(nextFasting(at(9, 21), day(9), day(10), month)?.kind).toBe("imsak");
  expect(nextFasting(at(12, 21), day(12), day(13), month)).toBeUndefined();
});
