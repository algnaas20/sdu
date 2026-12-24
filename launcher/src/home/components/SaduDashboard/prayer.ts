import { PRAYER_NAMES } from "./saduLanguage";

// Prayer times by standard solar formulas (as in PrayTimes.org) for any city. Asr uses a shadow factor of 1.
// Saudi Arabia (and the default Riyadh) uses Umm al-Qura: Fajr 18.5°, Isha 90 minutes after Maghrib
// (120 in Ramadan). Other countries use the method their authorities publish, else Muslim World League.
// Local clock offsets come from the city's IANA time zone per date, so daylight saving is followed.

export interface PrayerPlace {
  readonly country?: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly timezone: string;
}
export interface PrayerTime {
  readonly at: number;
  readonly name: string;
  readonly prayer: boolean;
}
interface Method {
  readonly fajr: number;
  /** Isha angle below the horizon, or minutes after Maghrib. */
  readonly isha: { angle: number } | { minutes: number };
}

const NAMES: readonly string[] = PRAYER_NAMES.ar;
const UMM_AL_QURA: Method = { fajr: 18.5, isha: { minutes: 90 } };
const METHODS: Record<string, Method> = {
  SA: UMM_AL_QURA,
  BH: UMM_AL_QURA,
  OM: UMM_AL_QURA,
  YE: UMM_AL_QURA,
  QA: { fajr: 18, isha: { minutes: 90 } },
  KW: { fajr: 18, isha: { angle: 17.5 } },
  AE: { fajr: 18.2, isha: { angle: 18.2 } },
  EG: { fajr: 19.5, isha: { angle: 17.5 } },
  JO: { fajr: 18, isha: { angle: 18 } },
  US: { fajr: 15, isha: { angle: 15 } },
  CA: { fajr: 15, isha: { angle: 15 } },
};
const MUSLIM_WORLD_LEAGUE: Method = { fajr: 18, isha: { angle: 17 } };
export const prayerMethod = (country?: string) => METHODS[(country ?? "").toUpperCase()] ?? MUSLIM_WORLD_LEAGUE;

const offsetFormats = new Map<string, Intl.DateTimeFormat>();
/** The zone's offset from UTC, in milliseconds, at `at` (UTC ms). */
export const zoneOffset = (zone: string, at: number) => {
  let format = offsetFormats.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hour12: false,
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    offsetFormats.set(zone, format);
  }
  const part: Record<string, number> = {};
  for (const { type, value } of format.formatToParts(new Date(at))) {
    part[type] = Number(value);
  }
  const local = Date.UTC(part.year, part.month - 1, part.day, part.hour % 24, part.minute, part.second);
  return local - (at - (at % 1000));
};

/** `hijriShift` moves the Hijri calendar by whole days, for a country whose sighting differs from Umm al-Qura. */
export const createPrayer = (place: PrayerPlace, names: readonly string[] = NAMES, hijriShift = 0) => {
  const LAT = place.latitude;
  const LNG = place.longitude;
  const method = prayerMethod(place.country);
  const rad = Math.PI / 180;
  const ramadan = (() => {
    try {
      const format = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
        month: "numeric",
        timeZone: place.timezone,
      });
      return (utcMs: number) => parseInt(format.format(new Date(utcMs + hijriShift * 86400000)), 10) === 9;
    } catch (e) {
      return () => false;
    }
  })();

  function sun(jd: number) {
    const d = jd - 2451545.0;
    const g = (357.529 + 0.98560028 * d) % 360;
    const q = (280.459 + 0.98564736 * d) % 360;
    const L = (q + 1.915 * Math.sin(g * rad) + 0.02 * Math.sin(2 * g * rad)) % 360;
    const e = 23.439 - 0.00000036 * d;
    let RA = Math.atan2(Math.cos(e * rad) * Math.sin(L * rad), Math.cos(L * rad)) / rad / 15;
    RA = (RA + 24) % 24;
    return { decl: Math.asin(Math.sin(e * rad) * Math.sin(L * rad)) / rad, eqt: q / 15 - RA };
  }
  function noonTime(jd: number) {
    const s = sun(jd);
    return 12 - ((((s.eqt % 24) + 36) % 24) - 12);
  }
  // Hours after midnight (UTC at the city's meridian) when the sun is `angle` degrees below the horizon.
  // NaN when the sun never gets that low (high latitudes in summer).
  function hourAngleTime(jd: number, angle: number, ccw: boolean) {
    const s = sun(jd);
    const t =
      Math.acos(
        (-Math.sin(angle * rad) - Math.sin(s.decl * rad) * Math.sin(LAT * rad)) /
          (Math.cos(s.decl * rad) * Math.cos(LAT * rad)),
      ) /
      rad /
      15;
    return noonTime(jd) + (ccw ? -t : t);
  }
  function asrTime(jd: number) {
    const s = sun(jd);
    const angle = -Math.atan(1 / (1 + Math.tan(Math.abs(LAT - s.decl) * rad))) / rad;
    return hourAngleTime(jd, angle, false);
  }
  function guardHour(h: number, fallback: number) {
    return Number.isFinite(h) ? h : fallback;
  }
  function julian(year: number, month: number, d: number) {
    const y = month <= 2 ? year - 1 : year;
    const m = month <= 2 ? month + 12 : month;
    const A = Math.floor(y / 100);
    const B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
  }

  // The six times of one local calendar day, as UTC milliseconds.
  function day(y: number, m: number, d: number): PrayerTime[] {
    const jd = julian(y, m, d) - LNG / (15 * 24);
    const midnight = Date.UTC(y, m - 1, d);
    const offset = zoneOffset(place.timezone, midnight + 12 * 3600000) / 3600000;
    const adj = (h: number) => h - LNG / 15 + offset; // to local clock hours
    const noon = adj(noonTime(jd + 12 / 24));
    // Polar day or night: no sunrise or sunset; keep the day readable around noon instead of failing.
    const sunrise = guardHour(adj(hourAngleTime(jd + 6 / 24, 0.833, true)), noon - 6);
    const maghrib = guardHour(adj(hourAngleTime(jd + 18 / 24, 0.833, false)), noon + 6);
    const night = 24 - (maghrib - sunrise);
    // High latitudes: when the sun never reaches the angle, use that share of the night (angle / 60).
    const guard = (h: number, fallback: number) => (Number.isFinite(h) ? h : fallback);
    const fajr = guard(adj(hourAngleTime(jd + 5 / 24, method.fajr, true)), sunrise - (method.fajr / 60) * night);
    const dhuhr = adj(noonTime(jd + 12 / 24)) + 1 / 60;
    const asr = guardHour(adj(asrTime(jd + 13 / 24)), noon + 3);
    const base = midnight - offset * 3600000;
    const ms = (h: number) => base + Math.round(h * 60) * 60000;
    const isha =
      "minutes" in method.isha
        ? maghrib + (method.isha.minutes + (ramadan(ms(maghrib)) ? 30 : 0)) / 60
        : guard(adj(hourAngleTime(jd + 18 / 24, method.isha.angle, false)), maghrib + (method.isha.angle / 60) * night);
    return [fajr, sunrise, dhuhr, asr, maghrib, isha].map((h, i) => ({ name: names[i], at: ms(h), prayer: i !== 1 }));
  }

  /** The local calendar date of `nowMs` in the city. */
  function today(nowMs: number) {
    const local = new Date(nowMs + zoneOffset(place.timezone, nowMs));
    return [local.getUTCFullYear(), local.getUTCMonth() + 1, local.getUTCDate()] as const;
  }

  // The next prayer (sunrise is skipped) after `now`, looking into tomorrow when needed.
  function next(nowMs: number) {
    const [y, m, d] = today(nowMs);
    for (let add = 0; add < 2; add++) {
      const t = new Date(Date.UTC(y, m - 1, d + add));
      const list = day(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
      for (const entry of list) {
        if (entry.prayer && entry.at > nowMs) {
          return entry;
        }
      }
    }
    return null;
  }

  // The last prayer (sunrise is skipped) at or before `now`, looking into yesterday when needed.
  function previous(nowMs: number) {
    const [y, m, d] = today(nowMs);
    for (let add = 0; add > -2; add--) {
      const t = new Date(Date.UTC(y, m - 1, d + add));
      const list = day(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
      for (let index = list.length - 1; index >= 0; index--) {
        if (list[index].prayer && list[index].at <= nowMs) {
          return list[index];
        }
      }
    }
    return null;
  }

  return { day, next, previous, ramadan, today };
};

export const RIYADH: PrayerPlace & { readonly name: string } = {
  name: "الرياض",
  latitude: 24.7136,
  longitude: 46.6753,
  timezone: "Asia/Riyadh",
  country: "SA",
};
export const prayer = createPrayer(RIYADH);
