import type { CameraEvent, RecorderAbout, RecorderFilm } from "./cameras";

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

/** Three ways to keep what a camera sees: as recorders come, better, and as well as this one can. */
export const filmLevels = ({ mostRate, qualities }: Pick<RecorderFilm, "mostRate" | "qualities">) => {
  const best = [...qualities].sort((one, other) => one - other).slice(-3);
  return [0.375, 0.625, 1].map((share, level) => ({
    quality: best[Math.min(level, best.length - 1)],
    rate: Math.round(mostRate * share),
  }));
};

/** The one of them it is nearest to. */
export const levelOf = (film: RecorderFilm) =>
  filmLevels(film).reduce(
    (nearest, { rate }, level, all) =>
      Math.abs(rate - film.rate) < Math.abs(all[nearest].rate - film.rate) ? level : nearest,
    0,
  );

/** Of what a second may take a camera uses about so much, measured over two days. */
const USED = 0.78;

/** About how many days its disks hold at this quality; 0 when that cannot be said. */
export const keptDays = (disks: NonNullable<RecorderAbout["disks"]>, films: readonly RecorderFilm[]) => {
  const room = disks.reduce((sum, disk) => sum + disk.capacity, 0) * 1024 * 8;
  const day = films.reduce((sum, film) => sum + film.rate, 0) * USED * (DAY_MS / 1000);
  return day > 0 ? Math.round(room / day) : 0;
};

const sameVisit = (event: CameraEvent, clip: CameraEvent) =>
  event.channel === clip.channel &&
  clip.from < (event.to ?? event.from) + SAME_MS &&
  (clip.to ?? clip.from) > event.from - SAME_MS;

/**
 * What this TV heard, and what the recorder kept while the TV was off or asleep, the newest first. Where both know of a
 * visit the TV's own line stays if it says who it was; of something that only moved the recorder knows better how long.
 */
export const mergeEvents = (heard: readonly CameraEvent[], kept: readonly CameraEvent[]): readonly CameraEvent[] => {
  const known = heard.filter((event) => event.kind !== "motion" || !kept.some((clip) => sameVisit(event, clip)));
  return [...known, ...kept.filter((clip) => !known.some((event) => sameVisit(event, clip)))]
    .sort((one, other) => other.from - one.from)
    .slice(0, MOST);
};
