import type { PlatformOverrides } from "../../contracts/platformOverrides";

import { ANDROID_ICON_ORIGIN } from "./androidIconOrigin";

// The Android TV shell (`android/`, MainActivity) puts this object on the page. Every method is synchronous on the
// Java side; lists come back as JSON text.
export interface SduAndroidBridge {
  /** Installed apps the TV can open: JSON `[{ "id": package, "name": label }]`. */
  apps(): string;
  /** Opens an installed app by package name; false when Android has no way to open it. */
  launch(id: string): boolean;
  /** Opens the TV's own settings. */
  openSettings(): void;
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

export const readAndroidApps = (bridge: SduAndroidBridge): unknown[] => {
  try {
    const parsed: unknown = JSON.parse(bridge.apps());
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
  } catch {
    return [];
  }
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
      bridge.openSettings();
    },
  }),
  nativeNavigation: (platform) => ({
    ...platform,
    commands: { ...platform.commands, openSamsungHome: () => bridge.openSettings() },
  }),
});
