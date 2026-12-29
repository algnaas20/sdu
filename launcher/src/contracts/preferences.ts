import type { Alerts } from "../shared/alerts";
import type { CameraCares, CameraPlace } from "../shared/cameras/cameras";
import type { HomeAppArrangement, HomeLayoutId } from "../shared/homeLayout";
import type { SoundChoice } from "../shared/navigationSound/tones";
import type { Adhan } from "../shared/prayer/prayerCall";
import type { Store } from "../shared/state/createStore";

import type { SduUpdateMode } from "./updates";

export type TimeFormat = "12" | "24";
export type TemperatureUnit = "C" | "F";
export type DateFormat = "compact" | "short" | "long" | "numeric-short" | "numeric" | "iso" | "none";
export type Theme = "classic" | "glass" | "pop" | "frost" | "gloss" | "amethyst" | "mint" | "halo";
// "tv" follows the TV clock. "weather" follows the weather location's time zone.
export type TimeZoneSource = "tv" | "weather";
export interface CustomGradient {
  readonly angle: number;
  readonly end: string;
  readonly start: string;
}
/** A team chosen for one of the two Sadu match slots (ESPN team id). */
export interface SaduTeam {
  readonly ar: string;
  readonly en: string;
  readonly id: number;
}
export interface WeatherLocation {
  readonly country_code?: string;
  readonly label?: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly name: string;
  readonly timezone?: string;
}
export interface SettingsValues {
  aeroClockStyle: "vertical" | "horizontal" | "minimal" | "bold";
  background: string;
  clockLayout: "classic" | "custom";
  clockPosition: "start" | "end";
  continueWatching: boolean;
  continueWatchingApps: string[];
  continueWatchingCoverArt: boolean;
  customColour: string;
  customGradient: CustomGradient;
  dateFormat: DateFormat;
  hdmiKeepVisible: Record<string, boolean>;
  hideDisconnectedHdmi: boolean;
  home: string[];
  homeAppLayout: HomeAppArrangement;
  homeCardColumns: number;
  homeLayout: HomeLayoutId;
  inputNames: Record<string, string>;
  language: string;
  numerals: "latn" | "arab";
  performanceMode: boolean;
  /** Which recording of the adhan he hears. */
  saduAdhan: Adhan;
  saduAppProfilesEnabled: boolean;
  /** Apps left in the background longer than this are closed by the watcher; 0 never closes them. */
  /** After how many hours without the remote the TV is turned off, with a notice first; 0 is never. */
  saduAwayHours: number;
  saduBackgroundCloseHours: number;
  /** When a notice comes that a camera saw a person or a car. */
  saduCameraAlerts: Alerts;
  /** Which notices he wants of each camera, by channel. */
  saduCameraCares: Record<string, CameraCares>;
  /** Apps over which no notice comes. */
  saduCameraExcept: Record<string, boolean>;
  /** Cameras he does not want to see, by channel. */
  saduCameraHidden: Record<string, boolean>;
  saduCameraNames: Record<string, string>;
  /** Their channels from the right to the left, as far as he has placed them; the others follow (shared/cameras). */
  saduCameraOrder: readonly number[];
  saduCameraPlace: CameraPlace;
  /** The owner's security cameras on Home; off until he turns them on and links his recorder (shared/cameras). */
  saduCameras: boolean;
  /** Prayer, weather and clock city of the Sadu home; null keeps Riyadh. */
  saduCity: WeatherLocation | null;
  saduDockCustomized: boolean;
  /** Days added to the Hijri date (-1, 0, 1), for a sighting that differs from Umm al-Qura. */
  /** How much of the wallpaper the glass lets through, percent (shared/turaif/turaifPainter.ts). */
  saduGlassClarity: number;
  /** Where a goal of one of his teams is told. */
  saduGoalAlerts: Alerts;
  saduGoalExcept: Record<string, boolean>;
  /** The network his guests may use, shown as a code on a button of Home; null without one. */
  saduGuestWifi: { readonly name: string; readonly password: string } | null;
  saduHijriShift: number;
  saduIdleEnabled: boolean;
  saduIdleMinutes: number;
  /** Sadu idle also over an HDMI source (PC, console); off leaves those inputs to Samsung's own protection. */
  saduIdleOverHdmi: boolean;
  /** SDU's own keyboard: in every app on Android, on SDU's pages elsewhere. */
  saduKeyboard: boolean;
  /** Dimmer and warmer pages from ten in the evening until the dawn prayer. */
  saduNightCalm: boolean;
  /** What the maker put on the TV beside: false keeps it off, true is wanted; null until he was asked (shared/lighten). */
  saduParts: Readonly<Record<string, boolean>> | null;
  /** Where the notice shows itself when a prayer begins, and with it the adhan. */
  saduPrayerAlerts: Alerts;
  /** The apps over which he wants none. */
  saduPrayerExcept: Record<string, boolean>;
  /** A button on Home that plays the Quran radio. */
  saduQuranRadio: boolean;
  /** The remote's Prime Video key opens Emby and its Disney+ key opens YouTube (off by default). */
  saduRemoteRemap: boolean;
  /** The remote's Settings key opens SDU's own menu, not the maker's (sdu/watcher/menu; on Android GlassMenu.java, where
   * the source key opens the inputs in the same look). */
  saduSettingsMenu: boolean;
  saduShowMatches: boolean;
  saduShowPrayer: boolean;
  /** Sleep timer: when the TV turns off (epoch ms) and the minutes chosen; null when off. */
  saduSleep: { at: number; minutes: number } | null;
  /** What the remote's keys sound like (shared/navigationSound); null until the owner has been asked. */
  saduSound: SoundChoice | null;
  saduSourcePins: Record<string, boolean>;
  saduTeams: SaduTeam[];
  /** These preferences were written by 2.0.0 or later (services/preferences/normalizeSettings.ts). */
  saduTidied: boolean;
  saduUpdateMode: SduUpdateMode;
  /** The volume bar and the mute mark in SDU's look (sdu/watcher/menu/VolumeBar.cs, GlassVolume.java). */
  saduVolumeBar: boolean;
  showContinueWatchingHeading: boolean;
  showDate: boolean;
  showInputsHeading: boolean;
  showLiveTv: boolean;
  showNetwork: boolean;
  showTime: boolean;
  showWeather: boolean;
  speed: number;
  tempUnit: TemperatureUnit;
  theme: Theme;
  timeFormat: TimeFormat;
  timeZone: TimeZoneSource;
  weatherLocation: WeatherLocation | null;
  weatherPhoto: boolean;
  weatherShowLocation: boolean;
}
export type SettingsSnapshot = Readonly<
  Omit<
    SettingsValues,
    "home" | "inputNames" | "weatherLocation" | "continueWatchingApps" | "hdmiKeepVisible" | "saduTeams" | "saduCity"
  >
> & {
  readonly home: readonly string[];
  readonly homeInitialized: boolean;
  readonly continueWatchingApps: readonly string[];
  readonly hdmiKeepVisible: Readonly<Record<string, boolean>>;
  readonly inputNames: Readonly<Record<string, string>>;
  readonly weatherLocation: Readonly<WeatherLocation> | null;
  readonly saduCity: Readonly<WeatherLocation> | null;
  readonly saduTeams: readonly SaduTeam[];
};
export type SettingsPreferences = Omit<SettingsValues, "home"> & { home: string[] | null };
export type SettingsDefaults = Omit<SettingsPreferences, "tempUnit" | "timeFormat"> & {
  tempUnit: TemperatureUnit | null;
  timeFormat: TimeFormat | null;
};
export interface SettingsStore extends Store<SettingsSnapshot> {
  update(patch: Partial<SettingsPreferences>): void;
}
export interface SettingsService extends SettingsStore {
  dispose(): void;
  load(): void;
}
