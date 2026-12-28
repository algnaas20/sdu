import type { CameraEvent } from "./cameras";

const GB = 1024;
const TB = GB * 1024;
const DAY_MS = 86_400_000;
/** A line of the TV's own log and one of the recorder are the same visit when they begin so close to each other. */
const SAME_MS = 20_000;
const MOST = 200;

/** Megabytes as somebody would say them. */
export const sizeOf = (megabytes: number) =>
  megabytes >= TB
    ? ({ count: String(Math.round((megabytes / TB) * 10) / 10), unit: "terabytes" } as const)
    : ({ count: String(Math.round(megabytes / GB)), unit: "gigabytes" } as const);

export const daysSince = (then: number, now: number) => Math.max(0, Math.floor((now - then) / DAY_MS));

/**
 * What this TV heard, and what the recorder kept while the TV was off or asleep, the newest first. Where both know of a
 * visit the TV's own line stays: it may know whether it was a person or a car.
 */
export const mergeEvents = (heard: readonly CameraEvent[], kept: readonly CameraEvent[]): readonly CameraEvent[] =>
  [
    ...heard,
    ...kept.filter(
      (clip) =>
        !heard.some(
          (event) =>
            event.channel === clip.channel &&
            clip.from < (event.to ?? event.from) + SAME_MS &&
            (clip.to ?? clip.from) > event.from - SAME_MS,
        ),
    ),
  ]
    .sort((one, other) => other.from - one.from)
    .slice(0, MOST);
