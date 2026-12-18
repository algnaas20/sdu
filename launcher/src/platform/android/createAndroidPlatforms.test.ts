import { describe, expect, it, vi } from "vitest";

import {
  ANDROID_APP_FILTERS,
  ANDROID_ICON_ORIGIN,
  createAndroidPlatforms,
  readAndroidApps,
  type SduAndroidBridge,
} from "./createAndroidPlatforms";

const bridge = (apps: string): SduAndroidBridge => ({
  apps: () => apps,
  launch: vi.fn(() => true),
  openSettings: vi.fn(),
});

describe("SDU Android platform", () => {
  it("reads the shell's app list with banner URLs and drops bad rows", () => {
    const rows = readAndroidApps(
      bridge(JSON.stringify([{ id: "net.mbc.shahidTV", name: "MBC Shahid" }, { id: 4 }, null, { name: "x" }])),
    );
    expect(rows).toEqual([
      {
        id: "net.mbc.shahidTV",
        name: "MBC Shahid",
        packageId: "net.mbc.shahidTV",
        iconPath: ANDROID_ICON_ORIGIN + "net.mbc.shahidTV",
      },
    ]);
    expect(readAndroidApps(bridge("not json"))).toEqual([]);
    expect(readAndroidApps(bridge("{}"))).toEqual([]);
  });

  it("hides SDU, other launchers and TCL panels by exact package name", () => {
    const hidden = ANDROID_APP_FILTERS.HIDDEN_APPS;
    expect(hidden.test("io.github.algnaas20.sdu")).toBe(true);
    expect(hidden.test("com.gathin.tvhome")).toBe(true);
    expect(hidden.test("com.tcl.browser")).toBe(true);
    expect(hidden.test("comXgathinXtvhome")).toBe(false);
    expect(hidden.test("net.mbc.shahidTV")).toBe(false);
    expect(ANDROID_APP_FILTERS.STORE_PACKAGE.test("net.mbc.shahidTV")).toBe(true);
  });

  it("launches by package and opens TV settings for the store and the home button", () => {
    const shell = bridge("[]");
    const platforms = createAndroidPlatforms(shell);
    const apps = platforms.apps?.({
      cacheInventory: true,
      dispose() {},
      launch() {},
      openStore() {},
      playFireplace() {},
      readInstalled: () => () => undefined,
    });
    apps?.launch({ id: "com.netflix.ninja", name: "Netflix" }, () => undefined);
    apps?.openStore();
    expect(shell.launch).toHaveBeenCalledWith("com.netflix.ninja");
    expect(shell.openSettings).toHaveBeenCalledTimes(1);
    expect(apps?.cacheInventory).toBe(false);
  });
});
