import { type TuraifDay, turaifMoment, type TuraifScene } from "../../shared/turaif/turaifTimeline";

const HOUR = 60 * 60 * 1000;
/** A winter's day in Riyadh: the whole of it goes by in so many seconds. */
export const DAY_SECONDS = 16;
const FAJR = 5.22;
const SUNRISE = 6.62;
const SUNSET = 17.23;
const DAY: TuraifDay = {
  fajr: FAJR * HOUR,
  sunrise: SUNRISE * HOUR,
  dhuhr: 11.93 * HOUR,
  asr: 14.9 * HOUR,
  maghrib: SUNSET * HOUR,
  isha: 18.73 * HOUR,
};
/** Seconds of the film and the hour it is then: slow where the sun rises and sets, quick over noon. */
const HOURS: readonly (readonly [second: number, hour: number])[] = [
  [0, 4.4],
  [1.3, 5.8],
  [4, 7.5],
  [6.4, 11.4],
  [8.4, 14.6],
  [11, 16.9],
  [12.2, 17.7],
  [13.4, 18.9],
  [DAY_SECONDS, 23.4],
];
const LAST = HOURS.length - 1;
const END_SPEED = 0.6;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const share = (value: number, from: number, to: number) => clamp((value - from) / (to - from));

/** How quickly the hours go by at one of the marks, so that the film never jerks between two of them. */
const speedAt = (mark: number) =>
  mark <= 0 || mark >= LAST
    ? END_SPEED
    : (HOURS[mark + 1][1] - HOURS[mark - 1][1]) / (HOURS[mark + 1][0] - HOURS[mark - 1][0]);

/** The hour of the day after so many seconds of the film. */
export const hourAt = (seconds: number) => {
  let mark = 0;
  while (mark < LAST - 1 && seconds >= HOURS[mark + 1][0]) {
    mark += 1;
  }
  const [from, fromHour] = HOURS[mark];
  const [to, toHour] = HOURS[mark + 1];
  const length = to - from;
  const part = share(seconds, from, to);
  const rest = 1 - part;
  return (
    fromHour * (1 + 2 * part) * rest * rest +
    speedAt(mark) * length * part * rest * rest +
    toHour * part * part * (3 - 2 * part) -
    speedAt(mark + 1) * length * part * part * rest
  );
};

/** Nothing stands before the sky here, so sun and moon cross all of it: they rise on the right and set behind Turaif. */
const RISE_X = 1640;
const SET_X = 250;
const HORIZON_Y = 760;
const SUN_PEAK = 610;
const MOON_PEAK = 590;
const MOONRISE = 17.9;
const NIGHT_HOURS = 12.3;

const way = (part: number, peak: number) => ({
  x: RISE_X + (SET_X - RISE_X) * part,
  y: HORIZON_Y - Math.sin(part * Math.PI) * peak,
});

export interface DayMoment {
  /** One strength for each of LANDS, and for each of SKIES. */
  readonly land: readonly number[];
  readonly moon: { readonly light: number; readonly x: number; readonly y: number };
  readonly sky: readonly number[];
  readonly stars: number;
  /** `low` is 1 at the horizon, where it is large and orange, and 0 high in the sky. */
  readonly sun: { readonly light: number; readonly low: number; readonly x: number; readonly y: number };
}

/**
 * In the order they lie over each other, each new one over the last; the night therefore begins and ends the day. Five
 * pictures of the land are enough: sunrise is still the land of dawn, and dusk already that of the night.
 */
export const LANDS = ["night", "dawn", "noon", "asr", "sunset", "night"] as const;
export const SKIES = ["night", "dawn", "sunrise", "noon", "asr", "sunset", "dusk", "night"] as const;
const LAND_OF: Record<TuraifScene, (typeof LANDS)[number]> = {
  asr: "asr",
  dawn: "dawn",
  dusk: "night",
  night: "night",
  noon: "noon",
  sunrise: "dawn",
  sunset: "sunset",
};

/** How strongly each picture shows: the old one stays whole underneath while the new one comes over it. */
const strengths = (all: readonly TuraifScene[], from: TuraifScene, to: TuraifScene, mix: number, early: boolean) => {
  const place = (scene: TuraifScene) => (early ? all.indexOf(scene) : all.lastIndexOf(scene));
  return all.map((_scene, index) => {
    if (index === place(from)) {
      return 1;
    }
    return index === place(to) ? mix : 0;
  });
};

/** What the sky shows at this hour of the film. */
export const dayMoment = (hour: number): DayMoment => {
  const { from, mix, stars, to } = turaifMoment(hour * HOUR, DAY);
  const early = hour < 12;
  // A little beyond both ends, so that it comes up from behind the walls instead of standing there at once.
  const daylight = (hour - SUNRISE) / (SUNSET - SUNRISE);
  const night = (hour - MOONRISE + (early ? 24 : 0)) / NIGHT_HOURS;
  const sun = way(Math.min(1.08, Math.max(-0.08, daylight)), SUN_PEAK);
  const moon = way(clamp(night), MOON_PEAK);
  return {
    land: strengths(LANDS, LAND_OF[from], LAND_OF[to], mix, early),
    moon: { ...moon, light: night > 0 && night < 1 ? share(HORIZON_Y - 22 - moon.y, 0, 60) : 0 },
    sky: strengths(SKIES, from, to, mix, early),
    stars,
    sun: {
      ...sun,
      light: share(hour, SUNRISE - 0.4, SUNRISE + 0.05) * (1 - share(hour, SUNSET - 0.05, SUNSET + 0.35)),
      low: 1 - clamp(Math.sin(clamp(daylight) * Math.PI) * 1.7),
    },
  };
};
