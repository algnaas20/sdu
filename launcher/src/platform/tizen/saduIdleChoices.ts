import type { SaduTeam, TimeFormat, WeatherLocation } from "../../contracts/preferences";
import { DEFAULT_SETTINGS } from "../../services/preferences/defaults";
import { normalizeSaduTeams, normalizeWeatherLocation } from "../../services/preferences/normalizeSettings";

import { requestSaduSystem, requestSaduSystemResult } from "./saduSystem";

/**
 * The idle screen is its own TV app (SaduIdle01) with its own storage, so Home hands it the owner's
 * choices through a file in the Sadu folder: the two teams, the city and the 12/24-hour clock.
 */
export interface SaduIdleChoices {
  readonly city: Readonly<WeatherLocation> | null;
  /** The language Home shows (Arabic or English), so the idle card speaks the same one. */
  readonly language: "ar" | "en";
  readonly teams: readonly SaduTeam[];
  readonly timeFormat: TimeFormat;
}

const FOLDER = "/opt/usr/share/sadu-home/";
const FILE = FOLDER + "idle-choices.json";

/** Wraps text in single quotes for the shell, so names with quotes or `$` stay plain text. */
export const shellQuote = (text: string) => "'" + text.replace(/'/g, "'\\''") + "'";

export const parseSaduIdleChoices = (text: string | undefined): SaduIdleChoices | undefined => {
  if (!text?.trim()) {
    return undefined;
  }
  try {
    const value = JSON.parse(text) as Record<string, unknown>;
    return {
      city: normalizeWeatherLocation(value.city),
      language: value.language === "en" ? "en" : "ar",
      teams: normalizeSaduTeams(value.teams, DEFAULT_SETTINGS.saduTeams),
      timeFormat: value.timeFormat === "24" ? "24" : "12",
    };
  } catch {
    return undefined;
  }
};

let shared = "";
export const shareSaduIdleChoices = (choices: SaduIdleChoices): void => {
  const text = JSON.stringify({
    city: choices.city,
    language: choices.language,
    teams: choices.teams,
    timeFormat: choices.timeFormat,
  });
  if (text === shared) {
    return;
  }
  shared = text;
  requestSaduSystem("/exec", {
    cmd:
      "mkdir -p " +
      FOLDER +
      " && printf '%s' " +
      shellQuote(text) +
      " > " +
      FILE +
      ".tmp && mv " +
      FILE +
      ".tmp " +
      FILE,
  }).catch((error: unknown) => {
    shared = "";
    console.warn("Sadu idle choices", error);
  });
};

export const readSaduIdleChoices = (): Promise<SaduIdleChoices | undefined> =>
  requestSaduSystemResult("/exec", { cmd: "cat " + FILE + " 2>/dev/null || true" })
    .then((reply) => parseSaduIdleChoices(reply?.output))
    .catch(() => undefined);
