import type { InputSource } from "../../contracts/launcher";
import type { PlatformOverrides } from "../../contracts/platformOverrides";
import type { Translate } from "../../shared/i18n/createTranslations";
import { partWanted } from "../../shared/lighten/lighten";
import type { RadioWord } from "../../shared/ownTiles/radioPlayer";
import { brandArabicName, type CastingState, type CastKind, type TvHealth, type TvSystem } from "../../shared/tvSystem";

import { ANDROID_ICON_ORIGIN } from "./androidIconOrigin";
import { type AndroidPartsBridge, createAndroidParts } from "./androidParts";
import { type AndroidCameraBridge, createAndroidCameras } from "./createAndroidCameras";
import { type AndroidUpdateBridge, createAndroidUpdates } from "./createAndroidUpdates";

// The Android TV shell (`android/`, MainActivity) puts this object on the page. Every method is synchronous on the
// Java side and returns at once; lists come back as JSON text.
export interface SduAndroidBridge extends AndroidCameraBridge, AndroidPartsBridge, AndroidUpdateBridge {
  /** Shows the TV's own question whether SDU may use its ADB service, then sets up what waited for it. */
  allow(): void;
  /** True once the owner has said yes to it. */
  allowed(): boolean;
  /** Installed apps the TV can open: JSON `[{ "id": package, "name": label }]`. */
  apps(): string;
  /** The TV maker (Build.MANUFACTURER), e.g. "TCL". */
  brand(): string;
  /** JSON `{ phone: { installed, on }, iphone: { installed, on }, busy, error }`. */
  casting(): string;
  /** When to call to prayer over other apps: JSON of shared/prayer/prayerCall.ts, PrayerPlan. */
  /** Gives these settings to his other TVs for a while, or stops with an empty text; the code for them, or "". */
  give(settings: string): string;
  /** The games of his teams to come (shared/goals/goals.ts, GoalPlan). */
  goalPlan(plan: string): void;
  /** Last system reading, JSON `{ availableMb, totalMb, cpu?, background? }`; each call starts the next reading. */
  health(): string;
  /** What the idle screen says from now on, drawn by the app itself: JSON of SaduIdle/idleFeed.ts. */
  idle(feed: string): void;
  /** HDMI inputs in port order: JSON `[{ "id", "number", "name"?, "connected" }]`. */
  inputs(): string;
  /** What the remote's keys do over other apps: JSON `{ menu, volume, away (hours), clarity }`. */
  keys(choice: string): void;
  /** Opens an installed app by package name; false when Android has no way to open it. */
  launch(id: string): boolean;
  /** Opens the screen a phone connects to, turning the receiver on first. */
  openCasting(kind: string): void;
  /** Shows an input full screen in the TV's own player; false when the TV refuses. */
  openInput(id: string): boolean;
  /** Opens the app store (Google Play), or the TV settings when it is missing. */
  openStore(): void;
  /** Opens the TV maker's own home screen, or the TV settings when it has none. */
  openTvHome(): void;
  prayerPlan(plan: string): void;
  /** Shows the next one now, for the owner to see and hear it. */
  prayerSample(): void;
  /** True while the app itself calls, over Home as well. */
  prayersEverywhere(): boolean;
  /** Plays this stream, or stops with an empty address; what becomes of it comes as the event "sdu-radio". */
  radio(url: string): void;
  radioMute(on: boolean): void;
  /** True when the last `allow()` came to nothing: refused, no answer, or network debugging is off. */
  refused(): boolean;
  /** True while the idle screen lies over Home itself, not over another app. */
  resting(): boolean;
  /** True while SDU's idle screen (SaduDream) is the TV's screen saver, over every app. */
  screensaver(): boolean;
  /** Turns phone or iPhone casting on or off through the TV's ADB service; returns at once. */
  setCasting(kind: string, on: boolean): void;
  /** Makes the idle screen the TV's screen saver after these minutes, or gives the TV its own back. */
  setScreensaver(on: boolean, minutes: number): void;
  /** Asks the TV with this code; the event "sdu-taken" brings what it gave, or "". */
  take(code: string): void;
}

declare global {
  interface Window {
    SduAndroid?: SduAndroidBridge;
  }
}

export { ANDROID_ICON_ORIGIN };

// Android package names are not Tizen's 10-character package ids: every app the shell lists is a real app.
// Hidden: SDU itself, other launchers and TCL system panels (the list the owner's previous TCL launcher hid).
const HIDDEN_PACKAGES = [
  "io.github.algnaas20.sdu",
  "com.gathin.tvhome",
  "tv.afnon.home",
  "com.tcl.magiconnectfree",
  "com.tcl.t_solo",
  "com.tcl.partnercustomizer",
  "com.tcl.browser",
  "com.tcl.suspension",
  "com.tcl.ui_mediaCenter",
];
export const ANDROID_APP_FILTERS = {
  STORE_PACKAGE: /./,
  HIDDEN_APPS: new RegExp("^(" + HIDDEN_PACKAGES.map((id) => id.split(".").join("\\.")).join("|") + ")$"),
} as const;

const parse = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

export const readAndroidApps = (bridge: SduAndroidBridge): unknown[] => {
  const parsed = parse(bridge.apps());
  if (!Array.isArray(parsed)) {
    return [];
  }
  return parsed
    .filter(
      (row): row is { id: string; name: string } =>
        !!row &&
        typeof row === "object" &&
        typeof (row as { id?: unknown }).id === "string" &&
        typeof (row as { name?: unknown }).name === "string",
    )
    .map((row) => ({
      id: row.id,
      name: row.name,
      packageId: row.id,
      iconPath: ANDROID_ICON_ORIGIN + encodeURIComponent(row.id),
    }));
};

const number = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : undefined);

export const readAndroidHealth = (bridge: SduAndroidBridge): TvHealth | undefined => {
  const row = parse(bridge.health()) as Record<string, unknown> | undefined;
  const availableMb = number(row?.availableMb);
  const totalMb = number(row?.totalMb);
  if (!row || availableMb === undefined || totalMb === undefined) {
    return undefined;
  }
  const background = Array.isArray(row.background)
    ? row.background.filter((id): id is string => typeof id === "string" && !ANDROID_APP_FILTERS.HIDDEN_APPS.test(id))
    : undefined;
  const cpu = number(row.cpu);
  return { availableMb, totalMb, ...(cpu === undefined ? {} : { cpu }), ...(background ? { background } : {}) };
};

export const readAndroidInputs = (bridge: SduAndroidBridge): InputSource[] => {
  const parsed = parse(bridge.inputs());
  if (!Array.isArray(parsed)) {
    return [];
  }
  const sources: InputSource[] = [];
  for (const row of parsed as unknown[]) {
    const input = row as Record<string, unknown> | null;
    const port = number(input?.number);
    if (!input || typeof input.id !== "string" || port === undefined) {
      continue;
    }
    sources.push({
      type: "HDMI",
      number: port,
      connected: input.connected === true,
      raw: input.id,
      ...(typeof input.name === "string" && input.name ? { editName: input.name } : {}),
    });
  }
  return sources;
};

const CAST_KINDS: readonly CastKind[] = ["phone", "iphone"];
// Tiles in All apps that turn a receiver on and open its connect screen; the icon is its app's banner.
const CAST_TILES = {
  phone: { id: "sdu:cast-phone", name: "sadu.castPhone", icon: "com.tcl.miracast" },
  iphone: { id: "sdu:cast-iphone", name: "sadu.castIphone", icon: "com.realtek.airplay2" },
} as const;

export const readAndroidCasting = (bridge: SduAndroidBridge): CastingState => {
  const row = parse(bridge.casting()) as Record<string, unknown> | undefined;
  if (!row) {
    return {};
  }
  const state: { -readonly [K in keyof CastingState]: CastingState[K] } = {};
  for (const kind of CAST_KINDS) {
    const entry = row[kind] as { installed?: unknown; on?: unknown } | undefined;
    if (entry?.installed === true) {
      state[kind] = entry.on === true;
    }
  }
  if (row.busy === "phone" || row.busy === "iphone") {
    state.busy = row.busy;
  }
  if (row.error === "failed" || row.error === "notAllowed") {
    state.error = row.error;
  }
  return state;
};

const castTiles = (bridge: SduAndroidBridge, translate: Translate) => {
  const state = readAndroidCasting(bridge);
  return CAST_KINDS.filter((kind) => state[kind] !== undefined).map((kind) => ({
    id: CAST_TILES[kind].id,
    name: translate(CAST_TILES[kind].name),
    packageId: CAST_TILES[kind].id,
    iconPath: ANDROID_ICON_ORIGIN + CAST_TILES[kind].icon,
  }));
};

const castKindOf = (id: string) => CAST_KINDS.find((kind) => CAST_TILES[kind].id === id);

export const createAndroidSystem = (bridge: SduAndroidBridge): TvSystem => {
  const brand = bridge.brand().trim() || "Android TV";
  return {
    brand,
    brandArabic: brandArabicName(brand),
    store: "Google Play",
    samsungFeatures: false,
    configureIdle: (enabled, minutes) => bridge.setScreensaver(enabled, minutes),
    configureRemote: ({ awayHours, glassClarity, keyboard, settingsMenu, volumeBar }) =>
      bridge.keys(
        JSON.stringify({ menu: settingsMenu, volume: volumeBar, keyboard, away: awayHours, clarity: glassClarity }),
      ),
    systemIdle: () => bridge.screensaver(),
    showIdle: (feed) => bridge.idle(feed),
    permission: { allowed: () => bridge.allowed(), ask: () => bridge.allow(), refused: () => bridge.refused() },
    resting: () => bridge.resting(),
    readHealth: () => Promise.resolve(readAndroidHealth(bridge)),
    updates: createAndroidUpdates(bridge),
    cameras: createAndroidCameras(bridge),
    copy: {
      give: (settings) => Promise.resolve(bridge.give(settings)),
      stop: () => void bridge.give(""),
      take: (code) =>
        new Promise((resolve) => {
          const taken = (event: Event) => {
            window.removeEventListener("sdu-taken", taken);
            resolve((event as CustomEvent<string>).detail || undefined);
          };
          window.addEventListener("sdu-taken", taken);
          bridge.take(code);
        }),
    },
    radio: {
      mute: (on) => bridge.radioMute(on),
      play: (url) => bridge.radio(url),
      stop: () => bridge.radio(""),
      subscribe(heard) {
        const listen = (event: Event) => heard((event as CustomEvent<RadioWord>).detail);
        window.addEventListener("sdu-radio", listen);
        return () => window.removeEventListener("sdu-radio", listen);
      },
    },
    goals: { configure: (plan) => bridge.goalPlan(JSON.stringify(plan)) },
    prayers: {
      configure: (plan) => bridge.prayerPlan(JSON.stringify(plan)),
      everywhere: () => bridge.prayersEverywhere(),
      sample: () => bridge.prayerSample(),
    },
    parts: createAndroidParts(bridge),
    casting: {
      open(kind) {
        partWanted(kind);
        bridge.openCasting(kind);
      },
      read: () => readAndroidCasting(bridge),
      set: (kind, on) => bridge.setCasting(kind, on),
    },
  };
};

export const createAndroidPlatforms = (
  bridge: SduAndroidBridge,
  translate: Translate,
  toast: (text: string) => void = () => undefined,
): PlatformOverrides => ({
  apps: (platform) => ({
    ...platform,
    cacheInventory: false,
    readInstalled(done) {
      done([...readAndroidApps(bridge), ...castTiles(bridge, translate)]);
      return () => undefined;
    },
    launch(app, refresh) {
      const cast = castKindOf(app.id);
      if (cast) {
        partWanted(cast);
        bridge.openCasting(cast);
      } else if (!bridge.launch(app.id)) {
        // Removed since the list was read: say so and read it again.
        toast(translate("apps.openFailed", { name: app.name }));
        refresh();
      }
    },
    openStore() {
      bridge.openStore();
    },
  }),
  // Inputs open in the TV's own player (Android has no picture-in-page for HDMI).
  inputs: (platform) => ({
    ...platform,
    canEmbed: false,
    ipControl: undefined,
    native: true,
    refreshBeforeHdmi: false,
    openNative(source) {
      // The TV's own id stays here: a source that went through the inputs service carries only what is shown.
      const id = readAndroidInputs(bridge).find((input) => input.number === source.number)?.raw;
      return typeof id === "string" && bridge.openInput(id);
    },
    read(done) {
      done(readAndroidInputs(bridge));
      return () => undefined;
    },
  }),
  nativeNavigation: (platform) => ({
    ...platform,
    commands: { ...platform.commands, openSamsungHome: () => bridge.openTvHome() },
  }),
});
