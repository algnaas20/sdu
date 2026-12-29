import { expect, it } from "vitest";

import { layPictures, partOf, picturesFor, spreadLight, unsoftened } from "./clearPicture";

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

it("takes back what the lens has softened, and makes nothing of an even wall", () => {
  const line = (x: number) => (x < 12 ? 40 : 200);
  const soft = Float32Array.from({ length: WIDE * HIGH }, (_, place) => {
    const x = place % WIDE;
    // About as soft as the lens: a fifth of the neighbours on both sides.
    return 0.56 * line(x) + 0.22 * (line(x - 1) + line(x + 1));
  });
  const back = unsoftened(soft, WIDE, HIGH, 14);
  const middle = 8 * WIDE;
  expect(back[middle + 12] - back[middle + 11]).toBeGreaterThan((soft[middle + 12] - soft[middle + 11]) * 1.3);
  const wall = unsoftened(new Float32Array(WIDE * HIGH).fill(90), WIDE, HIGH, 14);
  expect(Math.max(...wall) - Math.min(...wall)).toBeLessThan(0.01);
});

it("puts another light under the same colours", () => {
  const laid = layPictures(WIDE, HIGH);
  laid.add(picture(() => 100));
  expect(at(laid.merged(new Float32Array(WIDE * HIGH).fill(130)), 5, 5)).toBe(130);
});

it("asks for more pictures of a small part", () => {
  expect(picturesFor(480 * 270)).toBeGreaterThan(picturesFor(1920 * 1080));
});

it("cuts out the part he looks at, inside the still and no larger than the TV", () => {
  const still = { width: 3840, height: 2160 };
  expect(partOf(still, { times: 4, x: 0.5, y: 0.5 })).toMatchObject({ left: 1440, top: 810, wide: 960, outWide: 960 });
  expect(partOf(still, { times: 4, x: 1, y: 0 })).toMatchObject({ left: 2880, top: 0 });
  expect(partOf(still, { times: 1, x: 0.5, y: 0.5 })).toMatchObject({ wide: 3840, outWide: 1920, outHigh: 1080 });
});
