/** The hours of the Turaif wallpaper, tied to the city's own sun: Fajr, sunrise, Dhuhr, Asr, Maghrib and Isha. */
export type TuraifScene = "asr" | "dawn" | "dusk" | "night" | "noon" | "sunrise" | "sunset";

export interface TuraifDay {
  readonly asr: number;
  readonly dhuhr: number;
  readonly fajr: number;
  readonly isha: number;
  readonly maghrib: number;
  readonly sunrise: number;
}

interface Point {
  readonly x: number;
  readonly y: number;
}

export interface TuraifMoment {
  readonly from: TuraifScene;
  /** Share of `to` over `from`, in steps the eye cannot see, so equal moments need no new drawing. */
  readonly mix: number;
  readonly moon: Point | null;
  readonly stars: number;
  readonly sun: (Point & { readonly height: number }) | null;
  readonly to: TuraifScene;
}

const MINUTE = 60 * 1000;
const MIX_STEPS = 40;
/** Sun and moon rise behind the low walls, cross the open sky between the cards and set behind the sail wall. */
const RISE_X = 1262;
const SET_X = 652;
const HORIZON_Y = 742;
const SUN_PEAK = 596;
const MOON_PEAK = 560;

const share = (at: number, from: number, to: number) => Math.min(1, Math.max(0, (at - from) / Math.max(1, to - from)));
const smooth = (value: number) => value * value * (3 - 2 * value);

const arc = (progress: number, peak: number) => ({
  x: Math.round(RISE_X + (SET_X - RISE_X) * progress),
  y: Math.round(HORIZON_Y - Math.sin(progress * Math.PI) * peak),
});

/** What the sky shows at `now`; `day` holds the prayer times of the local day that contains `now`. */
export const turaifMoment = (now: number, day: TuraifDay): TuraifMoment => {
  const { asr, dhuhr, fajr, isha, maghrib, sunrise } = day;
  const between = (from: number, to: number, part: number) => from + (to - from) * part;
  const stops: readonly { readonly at: number; readonly scene: TuraifScene }[] = [
    { at: fajr, scene: "night" },
    { at: between(fajr, sunrise, 0.6), scene: "dawn" },
    { at: sunrise + 12 * MINUTE, scene: "sunrise" },
    { at: sunrise + 35 * MINUTE, scene: "sunrise" },
    { at: between(sunrise, dhuhr, 0.42), scene: "noon" },
    { at: between(dhuhr, asr, 0.45), scene: "noon" },
    { at: asr, scene: "asr" },
    { at: between(asr, maghrib, 0.5), scene: "asr" },
    { at: maghrib - 12 * MINUTE, scene: "sunset" },
    { at: maghrib + 3 * MINUTE, scene: "sunset" },
    { at: between(maghrib, isha, 0.4), scene: "dusk" },
    { at: between(maghrib, isha, 0.9), scene: "night" },
  ];
  const next = stops.findIndex((stop) => stop.at > now);
  const before = next > 0 ? stops[next - 1] : { at: now, scene: "night" as const };
  const after = next > 0 ? stops[next] : before;
  const mix =
    before.scene === after.scene ? 0 : Math.round(smooth(share(now, before.at, after.at)) * MIX_STEPS) / MIX_STEPS;

  const up = now > sunrise && now < maghrib;
  const daylight = share(now, sunrise, maghrib);
  const darkness = Math.min(
    1,
    Math.max(1 - share(now, fajr, between(fajr, sunrise, 0.6)), share(now, between(maghrib, isha, 0.3), isha)),
  );
  // The moon rides the dark hours, a little over the horizon at both ends. After midnight the night began yesterday.
  const nightLength = 24 * 60 * MINUTE - (between(maghrib, isha, 0.45) - between(fajr, sunrise, 0.7));
  const nightStart = between(maghrib, isha, 0.45) - (now < dhuhr ? 24 * 60 * MINUTE : 0);
  const nightShare = (now - nightStart) / nightLength;
  return {
    from: before.scene,
    to: after.scene,
    mix,
    sun: up ? { ...arc(daylight, SUN_PEAK), height: Math.sin(daylight * Math.PI) } : null,
    moon: nightShare > 0 && nightShare < 1 ? arc(nightShare, MOON_PEAK) : null,
    stars: Math.round(darkness * 20) / 20,
  };
};

/** Age of the moon from the Hijri day: 0 new, 0.5 full. A sliver stays in the sky on the darkest nights. */
export const moonAge = (hijriDay: number) => Math.min(0.94, Math.max(0.06, (hijriDay - 0.5) / 29.5));

/** Two moments with the same key paint the same picture. */
export const momentKey = (moment: TuraifMoment, hijriDay: number) =>
  JSON.stringify([
    moment.from,
    moment.mix ? moment.to : "",
    moment.mix,
    moment.sun,
    moment.moon,
    moment.stars,
    hijriDay,
  ]);
