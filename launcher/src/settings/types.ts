import type { RefObject } from "preact";

import type { LearnIpControlResult } from "../contracts/ipControl";
import type {
  AppPresentation,
  ClockFormatter,
  ContinueSource,
  InputOption,
  InstalledApp,
  LauncherConfig,
  SettingsBridge,
} from "../contracts/launcher";
import type {
  DateFormat,
  SaduTeam,
  SettingsSnapshot,
  SettingsStore,
  SettingsValues,
  TemperatureUnit,
  TimeFormat,
  TimeZoneSource,
  WeatherLocation,
} from "../contracts/preferences";
import type { WeatherSnapshot } from "../contracts/status";
import type { LauncherUpdateNotice } from "../contracts/updates";
import type { MessageKey } from "../shared/i18n/catalogues";
import type { Navigation } from "../shared/navigation/createNavigation";
import type { MutableStore, Store } from "../shared/state/createStore";

import type { Category, SettingsDrawerState } from "./layout/categories";

export interface SettingsInventorySnapshot {
  readonly apps: readonly Readonly<InstalledApp>[];
  readonly continueMessage: MessageKey | "";
  readonly continueSources: readonly ContinueSource[];
  readonly inputs: readonly InputOption[];
}
export interface SettingsInventory extends Store<SettingsInventorySnapshot> {
  dispose(): void;
}
export interface SettingsServices {
  applyCardSize(): void;
  applyClock(): void;
  canLearnIpControlInput(): boolean;
  clearHomeFocus(): void;
  clock: ClockFormatter;
  config: LauncherConfig;
  describeApp(app: InstalledApp): AppPresentation;
  dockSelection?(): { apps: readonly string[]; ports: readonly string[] };
  finishEditing(): void;
  learnIpControlInput(): Promise<LearnIpControlResult>;
  openStore(): void;
  searchLocations(query: string, done: (results: WeatherLocation[] | null) => void): () => void;
  useSamsungHome(): void;
  weather: Store<WeatherSnapshot>;
}
export interface SettingsActions {
  openStore(): void;
  saveInputName(port: string, value: string): void;
  setClockLayout(layout: "classic" | SettingsValues["aeroClockStyle"]): void;
  setClockPosition(position: SettingsValues["clockPosition"]): void;
  setContinueWatching(enabled: boolean): void;
  setContinueWatchingCoverArt(enabled: boolean): void;
  setContinueWatchingHeadingVisible(visible: boolean): void;
  setDateFormat(format: DateFormat): void;
  setDateVisible(visible: boolean): void;
  setHdmiKeepVisible(port: string, keep: boolean): void;
  setHdmiVisibility(hide: boolean): void;
  setHomeAppLayout(layout: SettingsValues["homeAppLayout"]): void;
  setHomeCardColumns(columns: number): void;
  setHomeLayout(layout: SettingsValues["homeLayout"]): void;
  setInputsHeadingVisible(visible: boolean): void;
  setLiveTvVisible(visible: boolean): void;
  setLocation(location: WeatherLocation | null): void;
  setLocationVisible(visible: boolean): void;
  setNetworkVisible(visible: boolean): void;
  setNumerals(numerals: "latn" | "arab"): void;
  setPerformanceMode(enabled: boolean): void;
  setSaduAppProfilesEnabled(enabled: boolean): void;
  setSaduCity(city: WeatherLocation | null): void;
  setSaduIdleEnabled(enabled: boolean): void;
  setSaduIdleMinutes(minutes: number): void;
  setSaduShowMatches(visible: boolean): void;
  setSaduShowPrayer(visible: boolean): void;
  setSaduSourcePin(port: string, pinned: boolean): void;
  setSaduTeam(slot: number, team: SaduTeam): void;
  /** How many teams Home shows: more adds suggestions to change, fewer drops the last ones. */
  setSaduTeamCount(count: number): void;
  setTempUnit(unit: TemperatureUnit): void;
  setTimeFormat(format: TimeFormat | "none"): void;
  setTimeVisible(visible: boolean): void;
  setTimeZone(source: TimeZoneSource): void;
  setWeatherVisible(visible: boolean): void;
  toggleApp(id: string): void;
  toggleContinueApp(id: string): void;
  useSamsungHome(): void;
}
export interface ViewState {
  /** Settings take the remote. Turned on a frame or two after `open`, so the panel's first frame stays light. */
  readonly active: boolean;
  readonly mounted: boolean;
  readonly open: boolean;
  readonly openedAt: number;
}
export interface SettingsEnvironment {
  actions: SettingsActions;
  bridge: SettingsBridge;
  categoryContent: RefObject<HTMLDivElement>;
  categoryMenu: RefObject<HTMLDivElement>;
  categoryScroll: RefObject<HTMLDivElement>;
  drawer: MutableStore<SettingsDrawerState>;
  inventory: SettingsInventory;
  navigation: Navigation;
  panes: Map<Category, HTMLElement>;
  root: RefObject<HTMLDivElement>;
  services: SettingsServices;
  settings: SettingsStore;
  updates: LauncherUpdateNotice;
  view: MutableStore<ViewState>;
}
export interface SettingsSectionProps {
  actions: SettingsActions;
  settings: SettingsSnapshot;
}
