import type { SettingsSnapshot } from "../../../contracts/preferences";
import { ALERTS } from "../../../shared/alerts";
import { CAMERA_CARES, CAMERA_PLACES, type CameraTune } from "../../../shared/cameras/cameras";
import type { MessageKey } from "../../../shared/i18n/catalogues";

export type TunePreferences = Pick<
  SettingsSnapshot,
  "saduCameraAlerts" | "saduCameraCares" | "saduCameraHidden" | "saduCameraNames" | "saduCameraPlace"
>;

/** What a row stands on now: a word of the catalogue, his own word, or a share in percent. */
export type TuneValue = { readonly key: MessageKey } | { readonly percent: number } | { readonly text: string };

export interface TuneRow {
  /** Changes it one step on or back: his own choice of SDU, or something in the camera itself. */
  change(step: -1 | 1): { readonly camera: CameraTune } | { readonly own: Partial<TunePreferences> };
  readonly id: string;
  readonly title: MessageKey;
  readonly value: TuneValue;
}

const NAMES = [
  "cameras.nameDoor",
  "cameras.nameYard",
  "cameras.nameGarage",
  "cameras.nameStreet",
  "cameras.nameRoof",
  "cameras.nameHall",
  "cameras.nameBack",
] as const;
const CARE_NAMES = {
  both: "cameras.caresBoth",
  person: "cameras.caresPerson",
  car: "cameras.caresCar",
  none: "cameras.caresNone",
} as const;
const PLACE_NAMES = {
  sky: "cameras.placeSky",
  side: "cameras.placeSide",
  wide: "cameras.placeWide",
  pair: "cameras.placePair",
} as const;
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

/** Everything that can be set for one camera, from what it says of itself; the name in his language. */
export const tuneRows = (
  channel: number,
  preferences: TunePreferences,
  tune: CameraTune | undefined,
  translate: (key: MessageKey) => string,
): TuneRow[] => {
  const id = String(channel);
  const names = ["", ...NAMES.map(translate)];
  const name = preferences.saduCameraNames[id] ?? "";
  const cares = preferences.saduCameraCares[id] ?? "both";
  const hidden = preferences.saduCameraHidden[id];
  const rows: TuneRow[] = [
    {
      id: "name",
      title: "cameras.tuneName",
      value: { text: name || "D" + channel },
      change: (step) => ({
        // A name he typed in the gear stands before the ready ones.
        own: { saduCameraNames: { ...preferences.saduCameraNames, [id]: turn(names, names.includes(name) ? name : "", step) } },
      }),
    },
    {
      id: "shown",
      title: "cameras.tuneShown",
      value: { key: hidden ? "cameras.off" : "cameras.on" },
      change: () => ({ own: { saduCameraHidden: { ...preferences.saduCameraHidden, [id]: !hidden } } }),
    },
    {
      id: "cares",
      title: "cameras.tuneCares",
      value: { key: CARE_NAMES[cares] },
      change: (step) => ({
        own: { saduCameraCares: { ...preferences.saduCameraCares, [id]: turn(CAMERA_CARES, cares, step) } },
      }),
    },
  ];
  const light = tune?.light;
  if (light) {
    rows.push({
      id: "light",
      title: "cameras.tuneLight",
      value: { key: LIGHT_NAMES[light] },
      change: (step) => ({ camera: { light: turn(LIGHTS, light, step) } }),
    });
  }
  for (const [part, title] of SHARES) {
    const share = tune?.[part];
    if (share !== undefined) {
      rows.push({
        id: part,
        title,
        value: { percent: share },
        change: (step) => ({ camera: { [part]: Math.min(100, Math.max(0, share + step * STEP)) } }),
      });
    }
  }
  // What goes for all of them: last, and the apps he leaves out are chosen in the settings.
  const common: TuneRow[] = [
    {
      id: "alerts",
      title: "cameras.tuneAlerts",
      value: { key: `alerts.${preferences.saduCameraAlerts}` },
      change: (step) => ({
        own: {
          saduCameraAlerts: turn(
            ALERTS.filter((where) => where !== "except" || preferences.saduCameraAlerts === "except"),
            preferences.saduCameraAlerts,
            step,
          ),
        },
      }),
    },
    {
      id: "place",
      title: "cameras.place",
      value: { key: PLACE_NAMES[preferences.saduCameraPlace] },
      change: (step) => ({ own: { saduCameraPlace: turn(CAMERA_PLACES, preferences.saduCameraPlace, step) } }),
    },
  ];
  if (tune?.turned !== undefined) {
    rows.push({
      id: "turned",
      title: "cameras.tuneTurned",
      value: { key: tune.turned ? "cameras.on" : "cameras.off" },
      change: () => ({ camera: { turned: !tune.turned } }),
    });
  }
  return [...rows, ...common];
};
