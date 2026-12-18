import type { InputSource } from "../../contracts/launcher";
import type { PlatformOverrides } from "../../contracts/platformOverrides";
import { brandArabicName, type TvHealth, type TvSystem } from "../../shared/tvSystem";

import { ANDROID_ICON_ORIGIN } from "./androidIconOrigin";

// The Android TV shell (`android/`, MainActivity) puts this object on the page. Every method is synchronous on the
// Java side and returns at once; lists come back as JSON text.
export interface SduAndroidBridge {
  /** Installed apps the TV can open: JSON `[{ "id": package, "name": label }]`. */
  apps(): string;
  /** The TV maker (Build.MANUFACTURER), e.g. "TCL". */
  brand(): string;
  /** Last system reading, JSON `{ availableMb, totalMb, cpu?, background? }`; each call starts the next reading. */
  health(): string;
  /** HDMI inputs in port order: JSON `[{ "id", "number", "name"?, "connected" }]`. */
  inputs(): string;
  /** Opens an installed app by package name; false when Android has no way to open it. */
  launch(id: string): boolean;
  /** Shows an input full screen in the TV's own player; false when the TV refuses. */
  openInput(id: string): boolean;
  /** Opens the app store (Google Play), or the TV settings when it is missing. */
  openStore(): void;
  /** Opens the TV maker's own home screen, or the TV settings when it has none. */
  openTvHome(): void;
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

export const createAndroidSystem = (bridge: SduAndroidBridge): TvSystem => {
  const brand = bridge.brand().trim() || "Android TV";
  return {
    brand,
    brandArabic: brandArabicName(brand),
    store: "Google Play",
    samsungFeatures: false,
    readHealth: () => Promise.resolve(readAndroidHealth(bridge)),
  };
};

export const createAndroidPlatforms = (bridge: SduAndroidBridge): PlatformOverrides => ({
  apps: (platform) => ({
    ...platform,
    cacheInventory: false,
    readInstalled(done) {
      done(readAndroidApps(bridge));
      return () => undefined;
    },
    launch(app) {
      bridge.launch(app.id);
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
      return typeof source.raw === "string" && bridge.openInput(source.raw);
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
