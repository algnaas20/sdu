import type { CameraEvent } from "./cameras";

const MINUTE_S = 60;

/** The parts of one line of the log: which word, how long, and the day it began when that is not today. */
export const eventParts = (event: CameraEvent, now: number) => {
  const seconds = Math.max(1, Math.round(((event.to ?? event.from) - event.from) / 1000));
  const today = new Date(now).toDateString() === new Date(event.from).toDateString();
  return {
    kind: `cameras.${event.kind}` as const,
    today,
    lasted:
      seconds < MINUTE_S
        ? { key: "cameras.seconds" as const, count: seconds }
        : { key: "cameras.minutes" as const, count: Math.round(seconds / MINUTE_S) },
  };
};
