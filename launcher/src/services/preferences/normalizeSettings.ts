import type { SaduTeam, SettingsDefaults, SettingsPreferences, WeatherLocation } from "../../contracts/preferences";
import { ALERTS } from "../../shared/alerts";
import { CAMERA_CARES, CAMERA_PLACES, type CameraCares } from "../../shared/cameras/cameras";
import { HOME_LAYOUT_IDS } from "../../shared/homeLayout";
import { SOUND_CHOICES } from "../../shared/navigationSound/tones";
import { ADHANS } from "../../shared/prayer/prayerCall";

import { normalizeColour, normalizeGradient } from "./storedBackground";

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

const choice = <T extends string>(value: unknown, options: readonly T[], fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback;

const boolean = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);
const text = (value: unknown, fallback: string) => (typeof value === "string" && value.trim() ? value : fallback);
const ids = (value: unknown, limit = Infinity): string[] =>
  Array.isArray(value)
    ? [
        ...new Set(value.filter((id): id is string => typeof id === "string" && /^[A-Za-z0-9_.:-]{1,200}$/.test(id))),
      ].slice(0, limit)
    : [];
const dictionary = <T extends string | boolean>(value: unknown, kind: "string" | "boolean"): Record<string, T> =>
  Object.entries(record(value)).reduce<Record<string, T>>(
    (result, [key, item]) => (typeof item === kind ? { ...result, [key]: item as T } : result),
    {},
  );

export const normalizeWeatherLocation = (value: unknown): WeatherLocation | null => {
  const item = record(value);
  if (
    typeof item.name !== "string" ||
    !item.name.trim() ||
    typeof item.latitude !== "number" ||
    !Number.isFinite(item.latitude) ||
    Math.abs(item.latitude) > 90 ||
    typeof item.longitude !== "number" ||
    !Number.isFinite(item.longitude) ||
    Math.abs(item.longitude) > 180
  ) {
    return null;
  }
  return {
    name: item.name,
    latitude: item.latitude,
    longitude: item.longitude,
    ...(typeof item.label === "string" ? { label: item.label } : {}),
    ...(typeof item.country_code === "string" ? { country_code: item.country_code } : {}),
    ...(typeof item.timezone === "string" && item.timezone ? { timezone: item.timezone } : {}),
  };
};

const team = (value: unknown): SaduTeam | null => {
  const item = record(value);
  return typeof item.id === "number" &&
    Number.isInteger(item.id) &&
    item.id > 0 &&
    typeof item.ar === "string" &&
    typeof item.en === "string"
    ? { id: item.id, ar: item.ar.slice(0, 60), en: item.en.slice(0, 60) }
    : null;
};
// Exactly two slots; a damaged slot falls back to its default team.
/** Home follows one to four teams, clubs or national teams. */
export const SADU_TEAMS_MAX = 4;
export const normalizeSaduTeams = (value: unknown, fallback: readonly SaduTeam[]): SaduTeam[] => {
  const list = Array.isArray(value) ? value : [];
  const chosen = list
    .slice(0, SADU_TEAMS_MAX)
    .map((entry, index) => team(entry) ?? (fallback[index] && { ...fallback[index] }))
    .filter((entry) => entry !== undefined);
  return list.some((entry) => team(entry)) ? chosen : fallback.map((slot) => ({ ...slot }));
};

// Validate current-schema values before publishing a snapshot or writing storage.
/** Background-close limits offered in Settings (hours; 0 = never close). */
export const SADU_CLOSE_HOURS = [0, 4, 8, 12, 24] as const;
/** Hours without the remote before the TV is turned off, offered in Settings (0 = never). */
export const SADU_AWAY_HOURS = [0, 2, 4, 6] as const;
/** Sleep timer lengths offered in Settings (minutes). */
export const SADU_SLEEP_MINUTES = [30, 60, 90, 120] as const;

/** A network has a name of 32 signs at most; without a password it is an open one. */
const guestWifi = (value: unknown): { name: string; password: string } | null => {
  const wifi = record(value);
  return typeof wifi.name === "string" && wifi.name.trim()
    ? { name: wifi.name.slice(0, 32), password: typeof wifi.password === "string" ? wifi.password.slice(0, 63) : "" }
    : null;
};

const normalizeSleep = (value: unknown): { at: number; minutes: number } | null => {
  const sleep = record(value);
  return typeof sleep.at === "number" &&
    Number.isFinite(sleep.at) &&
    SADU_SLEEP_MINUTES.includes(sleep.minutes as (typeof SADU_SLEEP_MINUTES)[number])
    ? { at: sleep.at, minutes: sleep.minutes as number }
    : null;
};

export const normalizeSettings = (
  value: unknown,
  defaults: SettingsDefaults,
  locale: { timeFormat(): "12" | "24"; tempUnit(): "C" | "F" },
  speedRange: { MIN: number; MAX: number },
): SettingsPreferences => {
  const saved = record(value);
  const data = { ...defaults, ...saved };
  const columns = data.homeCardColumns;
  const home = data.home;
  const validHome = Array.isArray(home) ? ids(home) : defaults.home;
  return {
    home: home === null ? null : validHome,
    theme: choice(
      data.theme,
      ["classic", "glass", "pop", "frost", "gloss", "amethyst", "mint", "halo"],
      defaults.theme,
    ),
    performanceMode: boolean(data.performanceMode, defaults.performanceMode),
    homeCardColumns:
      typeof columns === "number" && [3, 4, 5, 6, 7, 8].includes(columns) ? columns : defaults.homeCardColumns,
    homeAppLayout: choice(data.homeAppLayout, ["grid", "scroll"], defaults.homeAppLayout),
    homeLayout: choice(data.homeLayout, HOME_LAYOUT_IDS, defaults.homeLayout),
    background: text(data.background, defaults.background),
    customColour: normalizeColour(data.customColour, defaults.customColour),
    customGradient: normalizeGradient(data.customGradient, defaults.customGradient),
    weatherPhoto: boolean(data.weatherPhoto, defaults.weatherPhoto),
    speed:
      typeof data.speed === "number" && Number.isFinite(data.speed)
        ? Math.max(speedRange.MIN, Math.min(speedRange.MAX, data.speed))
        : defaults.speed,
    showWeather: boolean(data.showWeather, defaults.showWeather),
    showTime: boolean(data.showTime, defaults.showTime),
    showDate: boolean(data.showDate, defaults.showDate),
    showNetwork: boolean(data.showNetwork, defaults.showNetwork),
    tempUnit: data.tempUnit === "C" || data.tempUnit === "F" ? data.tempUnit : defaults.tempUnit || locale.tempUnit(),
    timeZone: choice(data.timeZone, ["tv", "weather"] as const, defaults.timeZone),
    weatherLocation: normalizeWeatherLocation(data.weatherLocation),
    weatherShowLocation: boolean(data.weatherShowLocation, defaults.weatherShowLocation),
    dateFormat: choice(
      data.dateFormat,
      ["compact", "short", "long", "numeric-short", "numeric", "iso", "none"],
      defaults.dateFormat,
    ),
    language: text(data.language, defaults.language),
    numerals: choice(data.numerals, ["latn", "arab"], defaults.numerals),
    clockLayout: choice(data.clockLayout, ["classic", "custom"], defaults.clockLayout),
    clockPosition: choice(data.clockPosition, ["start", "end"], defaults.clockPosition),
    aeroClockStyle: choice(data.aeroClockStyle, ["vertical", "horizontal", "minimal", "bold"], defaults.aeroClockStyle),
    timeFormat:
      data.timeFormat === "12" || data.timeFormat === "24"
        ? data.timeFormat
        : defaults.timeFormat || locale.timeFormat(),
    continueWatching: boolean(data.continueWatching, defaults.continueWatching),
    continueWatchingApps: ids(data.continueWatchingApps, 100),
    continueWatchingCoverArt: boolean(data.continueWatchingCoverArt, defaults.continueWatchingCoverArt),
    showContinueWatchingHeading: boolean(data.showContinueWatchingHeading, defaults.showContinueWatchingHeading),
    showInputsHeading: boolean(data.showInputsHeading, defaults.showInputsHeading),
    showLiveTv: boolean(data.showLiveTv, defaults.showLiveTv),
    // Until 2.0.0 plugs with nothing in them were shown unless he had said otherwise; from there on he says it.
    hideDisconnectedHdmi: saved.saduTidied === true ? boolean(data.hideDisconnectedHdmi, true) : true,
    saduTidied: true,
    hdmiKeepVisible: dictionary<boolean>(data.hdmiKeepVisible, "boolean"),
    inputNames: dictionary<string>(data.inputNames, "string"),
    saduIdleEnabled: boolean(data.saduIdleEnabled, defaults.saduIdleEnabled),
    saduIdleMinutes:
      typeof data.saduIdleMinutes === "number" && [1, 2, 5, 10].includes(data.saduIdleMinutes)
        ? data.saduIdleMinutes
        : defaults.saduIdleMinutes,
    saduAppProfilesEnabled: boolean(data.saduAppProfilesEnabled, defaults.saduAppProfilesEnabled),
    saduAwayHours: SADU_AWAY_HOURS.find((hours) => hours === data.saduAwayHours) ?? defaults.saduAwayHours,
    saduBackgroundCloseHours:
      typeof data.saduBackgroundCloseHours === "number" &&
      SADU_CLOSE_HOURS.includes(data.saduBackgroundCloseHours as (typeof SADU_CLOSE_HOURS)[number])
        ? data.saduBackgroundCloseHours
        : defaults.saduBackgroundCloseHours,
    saduCameras: boolean(data.saduCameras, defaults.saduCameras),
    saduAdhan: choice(data.saduAdhan, ADHANS, defaults.saduAdhan),
    saduGoalAlerts: choice(data.saduGoalAlerts, ALERTS, defaults.saduGoalAlerts),
    saduGoalExcept: dictionary<boolean>(data.saduGoalExcept, "boolean"),
    saduPrayerAlerts: choice(data.saduPrayerAlerts, ALERTS, defaults.saduPrayerAlerts),
    saduPrayerExcept: dictionary<boolean>(data.saduPrayerExcept, "boolean"),
    saduCameraAlerts: choice(data.saduCameraAlerts, ALERTS, defaults.saduCameraAlerts),
    saduCameraCares: Object.entries(dictionary<string>(data.saduCameraCares, "string")).reduce<
      Record<string, CameraCares>
    >((cares, [channel, care]) => ({ ...cares, [channel]: choice(care, CAMERA_CARES, "any") }), {}),
    saduCameraExcept: dictionary<boolean>(data.saduCameraExcept, "boolean"),
    saduCameraHidden: dictionary<boolean>(data.saduCameraHidden, "boolean"),
    saduCameraNames: dictionary<string>(data.saduCameraNames, "string"),
    saduCameraOrder: Array.isArray(data.saduCameraOrder)
      ? [
          ...new Set(
            data.saduCameraOrder.filter((channel): channel is number => Number.isInteger(channel) && channel > 0),
          ),
        ]
      : defaults.saduCameraOrder,
    saduCameraPlace: choice(data.saduCameraPlace, CAMERA_PLACES, defaults.saduCameraPlace),
    saduIdleOverHdmi: boolean(data.saduIdleOverHdmi, defaults.saduIdleOverHdmi),
    saduRemoteRemap: boolean(data.saduRemoteRemap, defaults.saduRemoteRemap),
    saduSettingsMenu: boolean(data.saduSettingsMenu, defaults.saduSettingsMenu),
    saduVolumeBar: boolean(data.saduVolumeBar, defaults.saduVolumeBar),
    saduKeyboard: boolean(data.saduKeyboard, defaults.saduKeyboard),
    saduGlassClarity: [20, 40, 60, 80, 100].includes(Number(data.saduGlassClarity))
      ? Number(data.saduGlassClarity)
      : 60,
    saduHijriShift: data.saduHijriShift === 1 || data.saduHijriShift === -1 ? data.saduHijriShift : 0,
    saduSleep: normalizeSleep(data.saduSleep),
    saduDockCustomized: boolean(data.saduDockCustomized, false),
    // SDU 1.2.6 knew only on and off, one sound: such an owner is asked as well.
    saduSound: SOUND_CHOICES.find((sound) => sound === data.saduSound) ?? defaults.saduSound,
    saduSourcePins: dictionary<boolean>(data.saduSourcePins, "boolean"),
    saduCity: normalizeWeatherLocation(data.saduCity),
    saduGuestWifi: guestWifi(data.saduGuestWifi),
    saduQuranRadio: boolean(data.saduQuranRadio, defaults.saduQuranRadio),
    saduNightCalm: boolean(data.saduNightCalm, defaults.saduNightCalm),
    saduParts: data.saduParts ? dictionary<boolean>(data.saduParts, "boolean") : null,
    saduShowMatches: boolean(data.saduShowMatches, defaults.saduShowMatches),
    saduShowPrayer: boolean(data.saduShowPrayer, defaults.saduShowPrayer),
    saduUpdateMode: choice(data.saduUpdateMode, ["manual", "auto"], defaults.saduUpdateMode),
    saduTeams: normalizeSaduTeams(data.saduTeams, defaults.saduTeams),
  };
};
