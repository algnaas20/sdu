import { expect, it } from "vitest";

import { layPictures, partOf, sharpen, spreadLight } from "./clearPicture";

const WIDE = 24;
const HIGH = 16;
/** Grey points, each as its place says. */
const picture = (light: (x: number, y: number) => number) =>
  Uint8ClampedArray.from({ length: WIDE * HIGH * 4 }, (_, at) =>
    at % 4 === 3 ? 255 : light((at >> 2) % WIDE, Math.floor((at >> 2) / WIDE)),
  );
const at = (points: Uint8ClampedArray, x: number, y: number) => points[(y * WIDE + x) * 4];

it("takes the noise out of what stands still", () => {
  const laid = layPictures(WIDE, HIGH);
  let seed = 7;
  const noise = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647 - 0.5) * 40;
  };
  const first = picture(() => 120 + noise());
  laid.add(first);
  for (let more = 0; more < 7; more++) {
    laid.add(picture(() => 120 + noise()));
  }
  const away = (points: Uint8ClampedArray) =>
    points.reduce((sum, value, index) => sum + (index % 4 === 3 ? 0 : Math.abs(value - 120)), 0);
  expect(away(laid.merged())).toBeLessThan(away(first) * 0.6);
});

it("keeps the first picture where something moves", () => {
  const laid = layPictures(WIDE, HIGH);
  laid.add(picture((x) => (x < 12 ? 40 : 200)));
  for (let more = 0; more < 7; more++) {
    laid.add(picture(() => 40));
  }
  const merged = laid.merged();
  expect(at(merged, 3, 8)).toBe(40);
  expect(at(merged, 20, 8)).toBe(200);
});

it("spreads a pale picture without tearing it apart", () => {
  const points = spreadLight(picture((x) => (x < 12 ? 110 : 150)));
  expect(at(points, 20, 8) - at(points, 3, 8)).toBe(80);
});

it("draws an edge tighter and leaves weak ones", () => {
  const strong = sharpen(
    picture((x) => (x < 12 ? 80 : 160)),
    WIDE,
    HIGH,
    1,
  );
  expect(at(strong, 11, 8)).toBeLessThan(80);
  expect(at(strong, 12, 8)).toBeGreaterThan(160);
  expect(at(strong, 3, 8)).toBe(80);
  const weak = sharpen(
    picture((x) => (x < 12 ? 100 : 104)),
    WIDE,
    HIGH,
    1,
  );
  expect(at(weak, 11, 8)).toBe(100);
});

it("cuts out the part he looks at, inside the still and no larger than the TV", () => {
  const still = { width: 3840, height: 2160 };
  expect(partOf(still, { times: 4, x: 0.5, y: 0.5 })).toMatchObject({ left: 1440, top: 810, wide: 960, outWide: 960 });
  expect(partOf(still, { times: 4, x: 1, y: 0 })).toMatchObject({ left: 2880, top: 0 });
  expect(partOf(still, { times: 1, x: 0.5, y: 0.5 })).toMatchObject({ wide: 3840, outWide: 1920, outHigh: 1080 });
});
