import type { PrayerTime } from "./prayer";

/** What a fasting day waits for: the fast ends at Maghrib, and begins at Fajr (imsak, by the Umm al-Qura calendar). */
export interface FastingTime {
  readonly at: number;
  readonly kind: "iftar" | "imsak";
}

/**
 * The next fasting time while it is Ramadan. `isRamadan` answers for the Hijri day of a moment; the night before a day
 * of Ramadan already waits for its imsak, and the night after the last day waits for nothing.
 */
export const nextFasting = (
  now: number,
  today: readonly PrayerTime[],
  tomorrow: readonly PrayerTime[],
  isRamadan: (at: number) => boolean,
): FastingTime | undefined => {
  const [fajr, , , , maghrib] = today;
  const next = [
    { at: fajr.at, kind: "imsak" as const },
    { at: maghrib.at, kind: "iftar" as const },
    { at: tomorrow[0].at, kind: "imsak" as const },
  ].find((time) => time.at > now);
  return next && isRamadan(next.at) ? next : undefined;
};
