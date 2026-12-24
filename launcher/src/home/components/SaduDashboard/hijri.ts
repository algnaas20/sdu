import { loadJson } from "./loadJson";

/**
 * The Hijri date as Saudi Arabia keeps it: the Umm al-Qura calendar, moved where the Saudi court announced the
 * first of a month on another day after the sighting of the crescent (it does so for four months only). The
 * announcements come from AlAdhan's calendar "HJCoSA"; without them, or before them, Umm al-Qura stands.
 */
export interface HijriDate {
  readonly day: number;
  /** 1 Muharram … 12 Dhul-Hijjah. */
  readonly month: number;
  readonly year: number;
}

const DAY_MS = 24 * 3600 * 1000;
/** Muharram, Ramadan, Shawwal, Dhul-Hijjah. */
const ANNOUNCED = [1, 9, 10, 12];
const RIYADH_OFFSET_MS = 3 * 3600 * 1000;

const calendar = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {
  day: "numeric",
  month: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
/** Umm al-Qura for a civil day, counted in days since 1970. */
const ummAlQura = (civilDay: number): HijriDate => {
  const parts = calendar.formatToParts(new Date(civilDay * DAY_MS + DAY_MS / 2));
  const part = (type: string) => parseInt(parts.find((entry) => entry.type === type)?.value ?? "", 10);
  return { day: part("day"), month: part("month"), year: part("year") };
};

/** Days each announced month started later (1) or earlier (-1) than Umm al-Qura, by "year-month". */
export type Announced = Readonly<Record<string, number>>;
let announced: Announced = {};
/** The owner's own correction (settings.saduHijriShift). While it is set it stands instead of the announcements. */
let shift = 0;
let edition = 0;
/** Grows whenever the dates may have changed: what was worked out from them before is old then. */
export const hijriEdition = () => edition;

export const setHijriRule = (next: { announced?: Announced; shift?: number }) => {
  announced = next.announced ?? announced;
  shift = next.shift ?? shift;
  edition += 1;
};

const nameOf = ({ month, year }: HijriDate) => year + "-" + month;
/** The month a civil day lies in by the calendar, with the day it really started. */
const monthAt = (civilDay: number) => {
  const date = ummAlQura(civilDay);
  const first = civilDay - date.day + 1;
  return { ...date, first, start: first + (announced[nameOf(date)] ?? 0) };
};

export const hijriOn = (civilDay: number): HijriDate => {
  if (shift) {
    return ummAlQura(civilDay + shift);
  }
  const own = monthAt(civilDay);
  // 29 or 30 days: the day after the 29th tells which.
  const next = monthAt(own.first + (ummAlQura(own.first + 29).day === 1 ? 29 : 30));
  const month = [next, own, monthAt(own.first - 1)].find((entry) => entry.start <= civilDay) ?? own;
  return { day: civilDay - month.start + 1, month: month.month, year: month.year };
};

// ---- The announcements --------------------------------------------------------------------------------------------

const CALENDAR = "https://api.aladhan.com/v1/gToH/";
const SAVED = "sdu.hijri.v1";
/** Round a first of the month the answer is asked for again this often; a month long under way does not change. */
const LOOK_MS = 60 * 60 * 1000;
const SETTLED_DAYS = 3;

interface SavedAnnounced {
  readonly at: Readonly<Record<string, number>>;
  readonly moved: Announced;
}
const only = (
  entry: Readonly<Record<string, number>>,
  keep: (name: string, value: number) => boolean,
): Record<string, number> =>
  Object.keys(entry).reduce<Record<string, number>>(
    (all, name) => (keep(name, entry[name]) ? { ...all, [name]: entry[name] } : all),
    {},
  );
const readSaved = (): SavedAnnounced => {
  try {
    const value = JSON.parse(localStorage.getItem(SAVED) ?? "null") as SavedAnnounced | null;
    return { at: value?.at ?? {}, moved: only(value?.moved ?? {}, (_, days) => [-1, 0, 1].includes(days)) };
  } catch {
    return { at: {}, moved: {} };
  }
};

const isFirst = async (civilDay: number, month: number) => {
  const date = new Date(civilDay * DAY_MS);
  const text = [date.getUTCDate(), date.getUTCMonth() + 1].map((part) => String(part).padStart(2, "0")).join("-");
  const answer = await loadJson<{ data?: { hijri?: { day?: string; month?: { number?: number } } } }>(
    CALENDAR + text + "-" + date.getUTCFullYear() + "?calendarMethod=HJCoSA",
    // The service lets a browser keep its answer for two hours; on the evening of a sighting that is too long.
    true,
  );
  const hijri = answer.data?.hijri;
  if (!hijri?.day || !hijri.month?.number) {
    throw new Error("No Hijri date");
  }
  return Number(hijri.day) === 1 && hijri.month.number === month;
};

/** Which announced months touch today: the one under way and one that may start tomorrow. */
export const monthsToAsk = (now: number) => {
  const today = Math.floor((now + RIYADH_OFFSET_MS) / DAY_MS);
  return [today, today + 2]
    .map((day) => ({ ...ummAlQura(day), first: day - ummAlQura(day).day + 1 }))
    .filter((entry, index, all) => ANNOUNCED.includes(entry.month) && (!index || entry.month !== all[0].month));
};

export const loadSavedHijri = () => setHijriRule({ announced: readSaved().moved });

/** Asks for the announcements that matter now. True when a date changed. */
export const refreshHijri = async (now = Date.now()): Promise<boolean> => {
  const saved = readSaved();
  let changed = false;
  for (const { first, month, year } of monthsToAsk(now)) {
    const name = year + "-" + month;
    const age = now - (saved.at[name] ?? 0);
    const settled = saved.at[name] !== undefined && saved.at[name] > (first + SETTLED_DAYS) * DAY_MS;
    if (settled || (age >= 0 && age < LOOK_MS)) {
      continue;
    }
    // The calendar gives the announced day the number 1 and leaves its neighbours as they were.
    const later = await isFirst(first + 1, month);
    const earlier = !later && (await isFirst(first - 1, month));
    const days = (later && 1) || (earlier && -1) || 0;
    changed = changed || (saved.moved[name] ?? 0) !== days;
    // Only this year's months are kept.
    const recent = (entry: Readonly<Record<string, number>>) =>
      only(entry, (key) => Number(key.split("-")[0]) >= year - 1);
    const next: SavedAnnounced = {
      at: { ...recent(saved.at), [name]: now },
      moved: { ...recent(saved.moved), [name]: days },
    };
    try {
      localStorage.setItem(SAVED, JSON.stringify(next));
    } catch {
      // Kept for this session only.
    }
    setHijriRule({ announced: next.moved });
    Object.assign(saved, next);
  }
  return changed;
};
