import { expect, it } from "vitest";

import { orderedCameras, shownCameras } from "./cameras";
import { daysSince, filmLevels, keptDays, levelOf, mergeEvents, sizeOf } from "./recorderText";

it("says the room of a disk the way it is bought", () => {
  expect(sizeOf(1_907_729)).toEqual({ count: "1.8", unit: "terabytes" });
  expect(sizeOf(307_200)).toEqual({ count: "300", unit: "gigabytes" });
  expect(daysSince(0, 86_400_000 * 12.5)).toBe(12);
});

it("puts the recorder's clips among what the TV heard, each visit once", () => {
  const heard = [{ channel: 3, kind: "person", from: 100_000, to: 110_000 }] as const;
  const kept = [
    { channel: 3, kind: "motion", from: 95_000, to: 130_000 },
    { channel: 4, kind: "motion", from: 95_000, to: 130_000 },
    { channel: 3, kind: "motion", from: 500_000, to: 510_000 },
  ] as const;
  expect(mergeEvents(heard, kept).map(({ channel, kind, from }) => [channel, kind, from])).toEqual([
    [3, "motion", 500_000],
    [3, "person", 100_000],
    [4, "motion", 95_000],
  ]);
});

it("offers three ways to keep a camera, and says how long the disk then lasts", () => {
  const film = { channel: 3, mostRate: 16_384, qualities: [20, 30, 45, 60, 75, 90], quality: 60, rate: 6144 };
  expect(filmLevels(film)).toEqual([
    { quality: 60, rate: 6144 },
    { quality: 75, rate: 10_240 },
    { quality: 90, rate: 16_384 },
  ]);
  expect(levelOf(film)).toBe(0);
  expect(levelOf({ ...film, rate: 16_384 })).toBe(2);
  // A disk that held 18 days of two cameras.
  const disks = [{ capacity: 1_907_729, free: 1_656_832, good: true }];
  expect(keptDays(disks, [film, { ...film, channel: 4 }])).toBe(19);
  expect(keptDays(disks, [])).toBe(0);
});

it("puts the cameras where he wants them, and a new one behind them", () => {
  const cameras = [3, 4, 5].map((channel) => ({ channel, name: "", online: true }));
  expect(orderedCameras(cameras, [4, 3]).map((camera) => camera.channel)).toEqual([4, 3, 5]);
  expect(shownCameras(cameras, { 3: true }, [5, 3, 4]).map((camera) => camera.channel)).toEqual([5, 4]);
  expect(shownCameras(cameras, {}).map((camera) => camera.channel)).toEqual([3, 4, 5]);
});

it("takes the recorder's word for how long something only moved", () => {
  const heard = [{ channel: 3, kind: "motion", from: 104_000, to: 104_000 }] as const;
  const kept = [{ channel: 3, kind: "motion", from: 95_000, to: 130_000 }] as const;
  expect(mergeEvents(heard, kept)).toEqual(kept);
  expect(mergeEvents(heard, [])).toEqual(heard);
});
