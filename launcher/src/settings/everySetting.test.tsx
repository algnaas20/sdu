import { act } from "@testing-library/preact";
import { createRef } from "preact";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { launcherConfig } from "../launcherConfig";
import { createWebosSystem } from "../platform/webos/createWebosPlatforms";
import { createSettingsService } from "../services/createSettingsService";
import type { CardSection } from "../shared/cardSettings";
import { placeCardSettings } from "../shared/cardSettings";
import { InputScopeContext } from "../shared/input/context";
import { createNavigation } from "../shared/navigation/createNavigation";
import { createStore } from "../shared/state/createStore";
import { setTvSystem, type TvSystem, tvSystem } from "../shared/tvSystem";
import { renderWithEnglish } from "../test/renderWithEnglish";

import { CardSettings } from "./CardSettings/CardSettings";
import { createCardEnvironment } from "./CardSettings/createCardEnvironment";
import { SettingsContent } from "./SettingsContent";
import { SettingsProvider } from "./SettingsProvider";
import { createSettingsActions } from "./state/createSettingsActions";
import type { SettingsEnvironment, SettingsServices, ViewState } from "./types";

// The owner's one condition for the new order of the gear (D-122): «اهم شي ما يكون فيه اعداد يختفي ولا اقدر احصله في مكان
// ثاني». Every row he could set in 1.4.0 has to be found, in the gear or inside its card.
const BOTH = [
  "home-prayer",
  "home-weather",
  "home-matches",
  "home-cameras",
  "home-time",
  "home-dates",
  "sadu-city:change",
  "sadu-glass-clarity:60",
  "sadu-sound:pearl",
  "sadu-clock-hours:24",
  "language:auto",
  "sadu-pin:HDMI 1",
  "app:youtube",
  "inputs-heading-visibility",
  "input-visibility",
  "hdmi-keep:1",
  "name:HDMI 1",
  "sadu-idle-duration:10",
  "sadu-idle-duration:0",
  "sadu-away-hours:4",
  "sadu-settings-menu",
  "sadu-volume-bar",
  "sadu-keyboard",
  "about:update",
  "update-mode:auto",
  "performance-mode",
  "maker-home:open",
] as const;
const SAMSUNG = [
  "live-tv-visibility",
  "ip-control-probe",
  "sadu-idle-hdmi",
  "sadu-sleep-timer:60",
  "sadu-remote-remap",
  "app-profiles",
  "background-close:12",
  "system:free-memory",
] as const;
const ANDROID = [
  "cast-phone",
  "cast-iphone",
  "idle:allow",
  "lighten:now",
  "part:ads",
  "part:voice",
  "part:extras",
] as const;
/** What an LG gives no app the right to do, or does not tell it: no switch for it. */
const NOT_LG = [
  "home-cameras",
  "input-visibility",
  "hdmi-keep:1",
  "sadu-away-hours:4",
  "sadu-settings-menu",
  "sadu-volume-bar",
  "update-mode:auto",
] as const;
const NOT_ORDINARY = [
  ...NOT_LG,
  ...ANDROID,
  ...SAMSUNG.filter((key) => key !== "live-tv-visibility"),
  "copy-settings:give",
] as const;
const CARDS: Readonly<Record<CardSection, readonly string[]>> = {
  prayer: [
    "prayer-alerts:except",
    "prayer-alerts-except:youtube",
    "prayer-adhan:haram",
    "prayer:try",
    "sadu-city:change",
    "sadu-hijri-shift:0",
  ],
  weather: ["sadu-city:change"],
  matches: ["sadu-team-count:4", "sadu-team0:change", "sadu-team1:change"],
  cameras: [
    "cameras-order:swap",
    "cameras-place:pair",
    "cameras-alerts:home",
    "cameras-alerts-except:youtube",
    "cameras:sample",
    "recorder:motion",
    "camera-shown-3",
    "camera-name-3",
    "camera-cares-3:person",
    "camera-zone-3:street",
    "camera-shown-4",
    "recorder:look",
    "recorder-film:2",
    "recorder:app",
    "recorder:phone",
    "recorder:remote",
    "recorder:unlink",
  ],
};

vi.mock("../platform/tizen/saduMaintenance", () => ({
  freeSaduMemory: () => Promise.resolve(0),
  readSaduHealth: () => Promise.resolve(undefined),
}));

const before = tvSystem();
const camera = (channel: number) => ({ channel, name: "", online: true });
const recorder: TvSystem["cameras"] = {
  about: () =>
    Promise.resolve({
      disks: [{ capacity: 1_907_729, free: 1_000_000, good: true }],
      films: [{ channel: 3, mostRate: 16_384, qualities: [60, 75, 90], quality: 60, rate: 6144 }],
      motions: [{ channel: 3, detects: true, tells: false, zone: "whole" }],
    }),
  clear: () => Promise.resolve(undefined),
  clips: () => Promise.resolve([]),
  configure: () => undefined,
  events: () => [],
  film: () => Promise.resolve(true),
  link: () => undefined,
  moment: () => Promise.resolve(undefined),
  mount: () => () => undefined,
  outside: false,
  pair: () => Promise.resolve(undefined),
  pairOn: () => Promise.resolve(true),
  phone: () => undefined,
  read: () => ({ status: "ready", address: "", cameras: [camera(3), camera(4)] }),
  subscribe: () => () => undefined,
  tune: () => Promise.resolve(true),
  tunes: () => Promise.resolve(undefined),
  unlink: () => undefined,
  watch: () => Promise.resolve(true),
  zone: () => Promise.resolve(true),
};
const android: Partial<TvSystem> = {
  brand: "TCL",
  parts: {
    prepare: () => Promise.resolve(true),
    read: () => Promise.resolve({ ads: false, extras: true, iphone: false, phone: false, voice: true }),
    set: () => Promise.resolve(true),
  },
  configureRemote: () => undefined,
  permission: { allowed: () => false, ask: () => undefined, refused: () => false },
  samsungFeatures: false,
};

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "offsetParent", "get").mockImplementation(() => document.body);
});
afterEach(() => {
  placeCardSettings(undefined);
  setTvSystem(before);
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const show = (preferences: Parameters<ReturnType<typeof createSettingsService>["update"]>[0]) => {
  const youtube = { id: "youtube", name: "YouTube" };
  const settings = createSettingsService({
    defaults: launcherConfig.DEFAULTS,
    locale: { tempUnit: () => "C", timeFormat: () => "12" },
    speedRange: launcherConfig.SPEED,
    storage: { getItem: () => null, setItem: () => undefined },
    storageKey: "test",
  });
  settings.update(preferences);
  const services = {
    config: launcherConfig,
    describeApp: () => ({ label: youtube.name }),
    dockSelection: () => ({ apps: ["youtube"], ports: [] }),
  } as unknown as SettingsServices;
  const ref = createRef<HTMLDivElement>();
  const scope = createCardEnvironment({ bridge: {} } as SettingsEnvironment).scope;
  const environment = {
    actions: createSettingsActions(settings, services, (action) => {
      action();
    }),
    bridge: { inputScope: scope, register: () => () => undefined },
    categoryContent: ref,
    categoryMenu: createRef(),
    categoryScroll: createRef(),
    drawer: createStore({ category: "home", expanded: true }),
    inventory: createStore({
      apps: [youtube],
      continueMessage: "",
      continueSources: [],
      inputs: [{ connected: true, placeholder: "", port: "HDMI 1" }],
    }),
    navigation: createNavigation(() => undefined),
    panes: new Map(),
    root: createRef(),
    services,
    settings,
    updates: {
      ...createStore({ check: "idle", install: "none", installedVersion: "2.0.0", latestVersion: null, unread: false }),
      acknowledge: () => undefined,
      checkNow: () => undefined,
      install: () => undefined,
    },
    view: createStore<ViewState>({ active: true, mounted: true, open: true, openedAt: 0 }),
  } as unknown as SettingsEnvironment;
  return environment;
};
const keys = (root: ParentNode = document) =>
  Array.from(root.querySelectorAll<HTMLElement>("[data-key]")).map((node) => node.dataset.key ?? "");
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 120)));

const lg: Partial<TvSystem> = { cameras: undefined, ...createWebosSystem({}) };
const onLg = BOTH.filter((key) => !NOT_LG.some((not) => not === key));

test.each([
  ["Samsung", {}, [...BOTH, ...SAMSUNG], []],
  ["Android", android, [...BOTH, ...ANDROID], []],
  ["LG", lg, [...onLg, "live-tv-visibility"], NOT_ORDINARY],
] as const)("the gear of a %s still holds every setting", async (_name, system, wanted, unwanted) => {
  vi.stubGlobal("requestIdleCallback", (run: () => void) => window.setTimeout(run, 0));
  vi.stubGlobal("cancelIdleCallback", (id: number) => window.clearTimeout(id));
  setTvSystem({ ...before, cameras: recorder, ...system });
  const environment = show({ hideDisconnectedHdmi: true });
  renderWithEnglish(
    <InputScopeContext.Provider value={environment.bridge.inputScope}>
      <SettingsProvider environment={environment}>
        <SettingsContent active />
      </SettingsProvider>
    </InputScopeContext.Provider>,
  );
  // The sections are built one by one while nothing else happens.
  await vi.waitFor(() => expect(keys()).toContain("gear-advanced:open"));
  if ("parts" in system) {
    // The TV is asked what it has before this row is there.
    await vi.waitFor(() => expect(keys()).toContain("lighten-parts:open"));
  }
  document.querySelectorAll<HTMLElement>('[data-key$=":open"]').forEach((more) => {
    if (more.dataset.key !== "maker-home:open") {
      void act(() => more.click());
    }
  });
  await settle();
  expect(wanted.filter((key) => !keys().includes(key)).join(" ")).toBe("");
  expect(unwanted.filter((key) => keys().includes(key)).join(" ")).toBe("");
});

test("an LG calls to prayer while SDU is open, or not at all", async () => {
  setTvSystem(lg as TvSystem);
  const card = createCardEnvironment(show({ saduPrayerAlerts: "except" }));
  const host = document.createElement("div");
  document.body.append(host);
  renderWithEnglish(<CardSettings environment={card.environment} listen={card.listen} />);
  void act(() => placeCardSettings({ entered: true, host, leave: () => undefined, section: "prayer" }));
  await vi.waitFor(() => expect(keys(host)).toContain("prayer-alerts:home"));
  expect(keys(host).filter((key) => key.startsWith("prayer-alerts"))).toEqual([
    "prayer-alerts:home",
    "prayer-alerts:off",
  ]);
});

test.each(Object.keys(CARDS) as CardSection[])("the %s card holds its own settings", async (section) => {
  setTvSystem({ ...before, cameras: recorder });
  const card = createCardEnvironment(show({ saduCameraAlerts: "except", saduPrayerAlerts: "except" }));
  const host = document.createElement("div");
  document.body.append(host);
  renderWithEnglish(<CardSettings environment={card.environment} listen={card.listen} />);
  void act(() => placeCardSettings({ entered: true, host, leave: () => undefined, section }));
  // Long sections are drawn part by part.
  await vi.waitFor(() => expect(CARDS[section].filter((key) => !keys(host).includes(key)).join(" ")).toBe(""));
});
