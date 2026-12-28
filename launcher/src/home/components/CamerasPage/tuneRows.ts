import type { CameraTune } from "../../../shared/cameras/cameras";
import type { MessageKey } from "../../../shared/i18n/catalogues";

/** What a row stands on now: a word of the catalogue, or a share in percent. */
export type TuneValue = { readonly key: MessageKey } | { readonly percent: number };

export interface TuneRow {
  /** Changes it one step on or back, in the camera itself. */
  change(step: -1 | 1): CameraTune;
  readonly id: string;
  readonly title: MessageKey;
  readonly value: TuneValue;
}

const LIGHTS = ["auto", "day", "night"] as const;
const LIGHT_NAMES = { auto: "cameras.lightAuto", day: "cameras.lightDay", night: "cameras.lightNight" } as const;
const SHARES = [
  ["brightness", "cameras.tuneBrightness"],
  ["contrast", "cameras.tuneContrast"],
  ["saturation", "cameras.tuneSaturation"],
  ["sharpness", "cameras.tuneSharpness"],
] as const;
const STEP = 5;

const turn = <T>(all: readonly T[], now: T, step: number) =>
  all[(Math.max(0, all.indexOf(now)) + step + all.length) % all.length];

/** The picture of one camera, from what it says of itself; everything else about it stands in the cameras' settings. */
export const tuneRows = (tune: CameraTune | undefined): TuneRow[] => {
  const rows: TuneRow[] = [];
  const light = tune?.light;
  if (light) {
    rows.push({
      id: "light",
      title: "cameras.tuneLight",
      value: { key: LIGHT_NAMES[light] },
      change: (step) => ({ light: turn(LIGHTS, light, step) }),
    });
  }
  for (const [part, title] of SHARES) {
    const share = tune?.[part];
    if (share !== undefined) {
      rows.push({
        id: part,
        title,
        value: { percent: share },
        change: (step) => ({ [part]: Math.min(100, Math.max(0, share + step * STEP)) }),
      });
    }
  }
  if (tune?.turned !== undefined) {
    rows.push({
      id: "turned",
      title: "cameras.tuneTurned",
      value: { key: tune.turned ? "cameras.on" : "cameras.off" },
      change: () => ({ turned: !tune.turned }),
    });
  }
  return rows;
};
