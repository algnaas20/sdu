import { describe, expect, it, vi } from "vitest";

import type { Translate } from "../../shared/i18n/createTranslations";

import {
  ANDROID_APP_FILTERS,
  ANDROID_ICON_ORIGIN,
  createAndroidPlatforms,
  createAndroidSystem,
  readAndroidApps,
  readAndroidCasting,
  readAndroidHealth,
  readAndroidInputs,
  type SduAndroidBridge,
} from "./createAndroidPlatforms";

const keyOnly: Translate = (key) => key;

const bridge = (apps: string, health = "{}"): SduAndroidBridge => ({
  cameraAsk: vi.fn(),
  cameraBack: vi.fn(),
  cameraChoice: vi.fn(),
  cameraEvents: () => "[]",
  cameraLink: vi.fn(),
  cameraPhone: vi.fn(),
  cameras: () => "{}",
  cameraShow: vi.fn(),
  cameraUnlink: vi.fn(),
  cameraSample: vi.fn(),
  cameraWanted: () => 0,
  goalPlan: vi.fn(),
  give: vi.fn(() => ""),
  take: vi.fn(),
  radio: vi.fn(),
  radioMute: vi.fn(),
  prayerPlan: vi.fn(),
  prayerSample: vi.fn(),
  prayersEverywhere: () => true,
  allow: vi.fn(),
  allowed: () => true,
  refused: () => false,
  apps: () => apps,
  brand: () => "TCL",
  packages: () => "{}",
  prepare: vi.fn(),
  setPackages: vi.fn(),
  casting: () => JSON.stringify({ phone: { installed: true, on: false }, iphone: { installed: false }, busy: "phone" }),
  health: () => health,
  idle: vi.fn(),
  keys: vi.fn(),
  resting: () => false,
  inputs: () =>
    JSON.stringify([
      { id: "tcl/HW15", number: 1, connected: true, name: "PS5" },
      { id: "tcl/HW16", number: 2, connected: false },
      { number: 3 },
    ]),
  openCasting: vi.fn(),
  openInput: vi.fn(() => true),
  screensaver: () => true,
  setCasting: vi.fn(),
  setScreensaver: vi.fn(),
  updateFetch: vi.fn(),
  updateInstall: vi.fn(),
  updateStatus: () => "null",
  launch: vi.fn(() => true),
  openStore: vi.fn(),
  openTvHome: vi.fn(),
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

  it("names the TV maker and its store, and keeps Samsung-only settings off", () => {
    const shell = bridge("[]");
    const system = createAndroidSystem(shell);
    system.configureRemote?.({ awayHours: 4, glassClarity: 60, keyboard: true, settingsMenu: true, volumeBar: false });
    expect(shell.keys).toHaveBeenCalledWith('{"menu":true,"volume":false,"keyboard":true,"away":4,"clarity":60}');
    expect(system).toMatchObject({ brand: "TCL", brandArabic: "TCL", store: "Google Play", samsungFeatures: false });
  });

  it("reads memory, processor and background apps, without SDU or hidden launchers", () => {
    const health = readAndroidHealth(
      bridge(
        "[]",
        JSON.stringify({
          availableMb: 860,
          totalMb: 1900,
          cpu: 21,
          background: ["com.netflix.ninja", "com.gathin.tvhome", 3],
        }),
      ),
    );
    expect(health).toEqual({ availableMb: 860, totalMb: 1900, cpu: 21, background: ["com.netflix.ninja"] });
    expect(readAndroidHealth(bridge("[]", JSON.stringify({ availableMb: 900, totalMb: 1900 })))).toEqual({
      availableMb: 900,
      totalMb: 1900,
    });
    expect(readAndroidHealth(bridge("[]", "oops"))).toBeUndefined();
  });

  it("launches by package and opens the store and the maker's home", () => {
    const shell = bridge("[]");
    const platforms = createAndroidPlatforms(shell, keyOnly);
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
    expect(shell.openStore).toHaveBeenCalledTimes(1);
    expect(apps?.cacheInventory).toBe(false);
  });
  it("says so and reads the list again when an app is gone", () => {
    const shell = { ...bridge("[]"), launch: () => false };
    const toast = vi.fn();
    const refresh = vi.fn();
    const apps = createAndroidPlatforms(shell, keyOnly, toast).apps?.({} as never);
    apps?.launch({ id: "gone.app", name: "Gone" }, refresh);
    expect(toast).toHaveBeenCalledWith("apps.openFailed");
    expect(refresh).toHaveBeenCalledTimes(1);
  });
  it("lists HDMI ports with their names and opens one by its Android input id", () => {
    const shell = bridge("[]");
    expect(readAndroidInputs(shell)).toEqual([
      { type: "HDMI", number: 1, connected: true, raw: "tcl/HW15", editName: "PS5" },
      { type: "HDMI", number: 2, connected: false, raw: "tcl/HW16" },
    ]);
    const inputs = createAndroidPlatforms(shell, keyOnly).inputs?.({} as never);
    // As the inputs service hands it over: without the TV's own id.
    expect(inputs?.openNative({ type: "HDMI", number: 1 }, null)).toBe(true);
    expect(shell.openInput).toHaveBeenCalledWith("tcl/HW15");
    expect(inputs?.openNative({ type: "HDMI", number: 4 }, null)).toBe(false);
  });
  it("reads casting, lists a tile per receiver and opens it from All apps", () => {
    const shell = bridge("[]");
    expect(readAndroidCasting(shell)).toEqual({ phone: false, busy: "phone" });
    const apps = createAndroidPlatforms(shell, keyOnly).apps?.({} as never);
    let listed: unknown;
    apps?.readInstalled((rows) => {
      listed = rows;
    });
    expect(listed).toEqual([
      {
        id: "sdu:cast-phone",
        name: "sadu.castPhone",
        packageId: "sdu:cast-phone",
        iconPath: ANDROID_ICON_ORIGIN + "com.tcl.miracast",
      },
    ]);
    apps?.launch({ id: "sdu:cast-phone", name: "x" }, () => undefined);
    expect(shell.openCasting).toHaveBeenCalledWith("phone");
    expect(shell.launch).not.toHaveBeenCalled();
    createAndroidSystem(shell).casting?.set("iphone", true);
    expect(shell.setCasting).toHaveBeenCalledWith("iphone", true);
  });
});
