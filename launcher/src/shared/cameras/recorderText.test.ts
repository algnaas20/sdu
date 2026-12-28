import { expect, it } from "vitest";

import { daysSince, mergeEvents, sizeOf } from "./recorderText";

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
