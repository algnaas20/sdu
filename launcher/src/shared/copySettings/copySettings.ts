import type { SettingsPreferences, SettingsSnapshot } from "../../contracts/preferences";

/**
 * What one of his TVs may take from another: his choices, and nothing that belongs to a TV itself (its plugs and their
 * names, its sleep timer, what its maker's remote does, how strong it is).
 */
export const COPIED = [
  "dateFormat",
  "language",
  "numerals",
  "saduAdhan",
  "saduAwayHours",
  "saduCameraAlerts",
  "saduCameraCares",
  "saduCameraHidden",
  "saduCameraNames",
  "saduCameraOrder",
  "saduCameraPlace",
  "saduCity",
  "saduGlassClarity",
  "saduGoalAlerts",
  "saduGuestWifi",
  "saduHijriShift",
  "saduIdleEnabled",
  "saduIdleMinutes",
  "saduKeyboard",
  "saduNightCalm",
  "saduPrayerAlerts",
  "saduQuranRadio",
  "saduSettingsMenu",
  "saduShowMatches",
  "saduShowPrayer",
  "saduSound",
  "saduTeams",
  "saduUpdateMode",
  "saduVolumeBar",
  "showDate",
  "showTime",
  "showWeather",
  "tempUnit",
  "timeFormat",
] as const satisfies readonly (keyof SettingsPreferences)[];
/** Named after apps, whose names differ from maker to maker: only for a TV of the same family. */
export const FAMILY_ONLY = [
  "home",
  "saduCameraExcept",
  "saduDockCustomized",
  "saduGoalExcept",
  "saduPrayerExcept",
] as const satisfies readonly (keyof SettingsPreferences)[];

export type TvFamily = "android" | "samsung";
type Patch = Partial<SettingsPreferences>;
const MARK = "samhan-settings";

const pick = (settings: SettingsSnapshot, keys: readonly (keyof SettingsPreferences)[]) =>
  keys.reduce<Record<string, unknown>>((all, key) => ({ ...all, [key]: settings[key] }), {});

export const packSettings = (settings: SettingsSnapshot, family: TvFamily) =>
  JSON.stringify({
    is: MARK,
    family,
    values: pick(settings, settings.homeInitialized ? [...COPIED, ...FAMILY_ONLY] : COPIED),
  });

/** The choices in what the other TV said, for this TV; undefined when it is something else. */
export const unpackSettings = (text: string, family: TvFamily): Patch | undefined => {
  try {
    const said = JSON.parse(text) as { family?: unknown; is?: unknown; values?: unknown };
    if (said.is !== MARK || typeof said.values !== "object" || !said.values) {
      return undefined;
    }
    const values = said.values as Record<string, unknown>;
    const keys: readonly string[] = said.family === family ? [...COPIED, ...FAMILY_ONLY] : COPIED;
    // The settings service looks at each value again before it keeps it.
    return (
      keys
        // A sound nobody has chosen there yet would ask him again here.
        .filter((key) => values[key] !== undefined && !(key === "saduSound" && values[key] === null))
        .reduce<Record<string, unknown>>((patch, key) => ({ ...patch, [key]: values[key] }), {})
    );
  } catch {
    return undefined;
  }
};

/** The same choices as they are now, to go back to them. */
export const keepSettings = (settings: SettingsSnapshot): Patch =>
  pick(settings, settings.homeInitialized ? [...COPIED, ...FAMILY_ONLY] : COPIED);

const SECRET = 4;
/** «150 4821»: where the other TV is in the network at home, and four figures it made up. */
export const showCode = (host: number, secret: string) => host + " " + secret;
export const readCode = (typed: string) => {
  const figures = typed.replace(/[٠-٩]/g, (figure) => String(figure.charCodeAt(0) - 0x0660)).replace(/\D/g, "");
  const host = Number(figures.slice(0, -SECRET));
  return figures.length > SECRET && host > 0 && host < 255 ? { host, secret: figures.slice(-SECRET) } : undefined;
};

/** How one TV reaches another; missing where the page can open no door at home. */
export interface TvCopy {
  /** Lets the others take this for a while; what they have to be told, or "" without a network. */
  give(settings: string): Promise<string>;
  /** Closes that door again. */
  stop(): void;
  /** What the TV with this code gives, or undefined. */
  take(code: string): Promise<string | undefined>;
}
