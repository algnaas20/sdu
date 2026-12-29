// First of all: while a prayer is called the remote belongs to the call.
// eslint-disable-next-line simple-import-sort/imports -- the order is the point
import "./shared/prayer/callKeys";
import { bindLauncherKeys } from "./app/bindLauncherKeys";
import { createLauncherApp } from "./app/createLauncherApp";
import { createLauncherInputScopes } from "./app/createLauncherInputScopes";
import { launcherRuntime as runtime } from "./app/initializeLauncherRuntime";
import { mountNightCalm } from "./app/mountNightCalm";
import { mountOwnButtons } from "./app/mountOwnButtons";
import { DAY_SEEN, introduceDay } from "./app/Day/introduceDay";
import { resolveSaduLanguage } from "./shared/i18n/resolveSaduLanguage";
import { mountSoundQuestion } from "./app/mountSoundQuestion";
import { mountToast } from "./app/mountToast";
import { mountWelcome } from "./app/mountWelcome";
import { isNewTv } from "./app/Question/firstQuestions";
import { startLauncherBoot } from "./app/startLauncherBoot";
import type { AppsService } from "./contracts/apps";
import type { ContinueWatchingService } from "./contracts/continueWatching";
import type { HomeWatcherService } from "./contracts/homeWatcher";
import type { InputsService } from "./contracts/inputs";
import type { ClockService } from "./contracts/launcher";
import type { NativeNavigation } from "./contracts/nativeNavigation";
import type { SettingsService } from "./contracts/preferences";
import type { NetworkService, WeatherService } from "./contracts/status";
import { createFireplaceKeyHandler } from "./fireplace/createFireplaceKeyHandler";
import { mountFireplace } from "./fireplace/mountFireplace";
import { homeBroken } from "./home/components/Safe";
import { mountHome } from "./home/index";
import { createInputPlaybackKeyHandler } from "./inputs/createInputPlaybackKeyHandler";
import { mountInputPlayback } from "./inputs/mountInputPlayback";
import { createAppsPlatform } from "./platform/tizen/createAppsPlatform";
import { createClockPlatform } from "./platform/tizen/createClockPlatform";
import { createContinueWatchingPlatform } from "./platform/tizen/createContinueWatchingPlatform";
import { createHomeWatcherPlatform } from "./platform/tizen/createHomeWatcherPlatform";
import { createInputsPlatform } from "./platform/tizen/createInputsPlatform";
import { createNativeNavigation } from "./platform/tizen/createNativeNavigation";
import { createNetworkPlatform } from "./platform/tizen/createNetworkPlatform";
import { createSamsungContinueWatchingProvider } from "./platform/tizen/createSamsungContinueWatchingProvider";
import { createStremioContinueWatchingProvider } from "./platform/tizen/createStremioContinueWatchingProvider";
import { type CameraTizen, createTizenCameras } from "./platform/tizen/createTizenCameras";
import { createWeatherPlatform } from "./platform/tizen/createWeatherPlatform";
import { defaultTemperatureUnit } from "./platform/tizen/defaultTemperatureUnit";
import { createTizenCopy } from "./platform/tizen/createTizenCopy";
import { createTizenGoals } from "./platform/tizen/createTizenGoals";
import { createTizenParts } from "./platform/tizen/createTizenParts";
import { createTizenPrayers } from "./platform/tizen/createTizenPrayers";
import { createSaduUpdateInstaller } from "./platform/tizen/saduUpdate";
import { createCinemetaArtworkLookup } from "./services/continueWatching/createCinemetaArtworkLookup";
import { createAppsService } from "./services/createAppsService";
import { createClockService } from "./services/createClockService";
import { createContinueWatchingService } from "./services/createContinueWatchingService";
import { createHomeWatcherService } from "./services/createHomeWatcherService";
import { createInputsService } from "./services/createInputsService";
import { createLauncherUpdates } from "./services/createLauncherUpdates";
import { createNetworkService } from "./services/createNetworkService";
import { createSettingsService } from "./services/createSettingsService";
import { createWeatherService } from "./services/createWeatherService";
import { mountSettings } from "./settings/index";
import { appCatalog } from "./shared/apps/appCatalog";
import { startFocusMark } from "./shared/focusMark/startFocusMark";
import { isMediaPlaying } from "./shared/mediaPlaying";
import { createNavigationSound } from "./shared/navigationSound/createNavigationSound";
import { withOwnTiles } from "./shared/ownTiles/ownTiles";
import { SDU_VERSION } from "./shared/sduVersion";
import {
  heavyParts,
  keepLight,
  keepSetUp,
  lighten,
  lightenState,
  lookAtParts,
  prepareTv,
  setUp,
} from "./shared/lighten/lighten";
import { PART_NAMES } from "./shared/lighten/parts";
import { setTvSystem, tvSystem } from "./shared/tvSystem";

const createPlatform = <Platform>(create: () => Platform, override?: (platform: Platform) => Platform) => {
  const platform = create();
  return override?.(platform) ?? platform;
};

const home = document.getElementById("home-root");
const settingsHost = document.getElementById("settings-root");
const toastHost = document.getElementById("toast-root");
const fireplaceHost = document.getElementById("fireplace-root");
const inputPlaybackHost = document.getElementById("input-playback-root");
if (!home || !settingsHost || !toastHost || !fireplaceHost || !inputPlaybackHost) {
  throw new Error("Launcher mount points are missing.");
}
const hotData = import.meta.hot
  ? (import.meta.hot.data as {
      apps?: AppsService;
      clock?: ClockService;
      continueWatching?: ContinueWatchingService;
      inputs?: InputsService;
      homewatch?: HomeWatcherService;
      nativeNavigation?: NativeNavigation;
      network?: NetworkService;
      preferences?: SettingsService;
      stopBoot?: () => void;
      weather?: WeatherService;
    })
  : undefined;
const homewatch =
  hotData?.homewatch ||
  createHomeWatcherService({
    appId: runtime.config.APP_ID,
    catalog: appCatalog,
    now: () => Date.now(),
    platform: createHomeWatcherPlatform(window),
    timers: window,
  });
runtime.homewatch = homewatch;
const nativeNavigation =
  hotData?.nativeNavigation ||
  createPlatform(() => createNativeNavigation(window), runtime.platforms?.nativeNavigation);
runtime.nativeNavigation = nativeNavigation;
runtime.homewatch = { ...runtime.homewatch, ...nativeNavigation.commands };
nativeNavigation.start();
const clock =
  hotData?.clock ||
  createClockService({
    platform: createClockPlatform(window, () => runtime.settings?.getSnapshot().numerals ?? "latn"),
    now: () => Date.now(),
    timers: window,
  });
runtime.clock = clock;
const settings =
  hotData?.preferences ||
  createSettingsService({
    defaults: runtime.config.DEFAULTS,
    storageKey: runtime.config.STORAGE_KEY,
    storage: {
      getItem: (key) => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
    },
    speedRange: runtime.config.SPEED,
    locale: {
      timeFormat: clock.defaultTimeFormat,
      tempUnit: () =>
        defaultTemperatureUnit(navigator.languages?.length ? navigator.languages : [navigator.language], Intl),
    },
  });
runtime.settings = settings;
const newTv = isNewTv(localStorage, runtime.config.STORAGE_KEY);
if (!hotData?.preferences) {
  settings.load();
}
const apps =
  hotData?.apps ||
  createAppsService({
    catalog: appCatalog,
    config: runtime.config,
    platform: withOwnTiles(
      createPlatform(() => createAppsPlatform(window), runtime.platforms?.apps),
      settings,
      {
        open: (id) => ownButtons.open(id),
        translate: (key, values) => runtime.translate(key, values),
      },
    ),
    storage: {
      getItem: (key) => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
    },
  });
runtime.apps = apps;
const inputs =
  hotData?.inputs ||
  createInputsService({
    platform: createPlatform(() => createInputsPlatform(window), runtime.platforms?.inputs),
    settings,
    timers: window,
    translate: (key, values) => runtime.translate(key, values),
    toast: (message) => runtime.toast(message),
  });
runtime.inputs = inputs;
const network =
  hotData?.network ||
  createNetworkService({
    platform: createNetworkPlatform(window),
    settings,
    timers: window,
  });
runtime.network = network;
const weather =
  hotData?.weather ||
  createWeatherService({
    platform: createWeatherPlatform(window),
    settings,
    clock,
    storage: {
      getItem: (key) => localStorage.getItem(key),
      setItem: (key, value) => localStorage.setItem(key, value),
    },
    now: () => Date.now(),
    timers: window,
  });
runtime.weather = weather;
const continueWatching =
  hotData?.continueWatching ||
  runtime.continueWatching ||
  createContinueWatchingService({
    apps: runtime.apps,
    artwork: createCinemetaArtworkLookup({
      createRequest: () => new XMLHttpRequest(),
      excludedSourceIds: new Set(
        appCatalog.apps.find(({ key }) => key === "youtube")?.variants.map(({ appId }) => appId),
      ),
      storage: {
        getItem: (key) => localStorage.getItem(key),
        setItem: (key, value) => localStorage.setItem(key, value),
      },
      timers: window,
    }),
    clock,
    elapsed: () => performance.now(),
    now: () => Date.now(),
    platform: createContinueWatchingPlatform(window),
    providers: [
      createStremioContinueWatchingProvider({
        catalog: appCatalog,
        runtime,
        createRequest: () => new XMLHttpRequest(),
        timers: window,
      }),
      createSamsungContinueWatchingProvider({
        catalog: appCatalog,
        runtime,
        createRequest: () => new XMLHttpRequest(),
        now: () => Date.now(),
      }),
    ],
    settings,
    timers: window,
  });
runtime.continueWatching = continueWatching;
const toast = mountToast(toastHost);
const fireplace = mountFireplace(fireplaceHost, (key, values) => runtime.translate(key, values));
const previousFireplace = window.Fireplace;
window.Fireplace = fireplace.bridge;
const previousCommands = {
  toast: runtime.toast,
  hideToast: runtime.hideToast,
};
Object.assign(runtime, toast.bridge);
const disposeInputPlayback = mountInputPlayback(inputPlaybackHost, { inputs });
const navigationSound = createNavigationSound(window, runtime.config.KEY, () => settings.getSnapshot().saduSound);
const stopFocusMark = startFocusMark(document, navigationSound.moved);
const soundQuestion = mountSoundQuestion(document, {
  focusHome: () => runtime.homeScreen?.focus(),
  fresh: newTv,
  keys: runtime.config.KEY,
  play: navigationSound.play,
  ready() {
    if (!lightenState.getSnapshot().now) {
      return undefined;
    }
    const home = newTv && (settings.getSnapshot().saduParts === null || setUp() !== "done");
    return {
      asks: tvSystem().permission?.allowed() === false,
      go: () =>
        void (home ? prepareTv(settings) : lighten(settings)).then((done) =>
          runtime.toast(runtime.translate(done ? "parts.done" : "parts.notDone")),
        ),
      home,
      later: () => home && keepSetUp("later"),
      names: heavyParts(settings.getSnapshot()).map((id) => runtime.translate(PART_NAMES[id])),
    };
  },
  settings,
  toast: (message) => runtime.toast(message),
  translate: (key, values) => runtime.translate(key, values),
});
const ownButtons = mountOwnButtons(document, {
  focusHome: () => runtime.homeScreen?.focus(),
  keys: runtime.config.KEY,
  refresh: () => runtime.apps.load(),
  resting: () => tvSystem().resting?.() ?? false,
  settings,
  toast: (message) => runtime.toast(message),
  translate: (key, values) => runtime.translate(key, values),
});
const disposeNightCalm = mountNightCalm(document, settings);
const stopKeepingLight = keepLight(settings);
const dispose = () => {
  soundQuestion.dispose();
  disposeNightCalm();
  stopKeepingLight();
  ownButtons.dispose();
  stopFocusMark();
  navigationSound.dispose();
  disposeInputPlayback();
  Object.assign(runtime, previousCommands);
  window.Fireplace = previousFireplace;
  fireplace.dispose();
  toast.dispose();
};

// Each TV type has its own releases (shared/tvSystem.ts); Samsung's are the default.
const tvUpdates = tvSystem().updates;
if (runtime.tizen && !tvSystem().cameras) {
  const { application, filesystem } = runtime.tizen as unknown as CameraTizen;
  setTvSystem({
    ...tvSystem(),
    cameras: createTizenCameras({
      files: filesystem,
      hide: () => application?.getCurrentApplication?.().hide?.(),
    }),
    copy: createTizenCopy(filesystem),
    goals: createTizenGoals(filesystem),
    parts: createTizenParts(),
    prayers: createTizenPrayers(),
  });
}
if (newTv) {
  // Whether SDU can set this TV up is known before the first question.
  void lookAtParts();
}
const updates = createLauncherUpdates(
  tvUpdates?.version ?? SDU_VERSION,
  tvUpdates?.installer ?? createSaduUpdateInstaller(),
  {
    auto: () => settings.getSnapshot().saduUpdateMode === "auto",
    healthy: () => !homeBroken(),
    playing: () => isMediaPlaying(inputs.getSnapshot().playback),
    release: tvUpdates?.release,
    resting: () => tvSystem().resting?.() ?? false,
  },
);
let disposeApp: (() => void) | undefined;
let unbindKeys: (() => void) | undefined;
// Home can fail while the greeting is still being mounted.
let disposeWelcome = () => {};
const startLauncher = () => {
  try {
    const app = createLauncherApp(
      runtime,
      { home, settings: settingsHost },
      { home: mountHome, settings: mountSettings },
      updates,
      settings,
    );
    disposeApp = app.dispose;
    const inputScopes = createLauncherInputScopes({
      fireplace: createFireplaceKeyHandler(runtime.config.KEY, fireplace.bridge),
      home: app.home,
      inputs: createInputPlaybackKeyHandler(runtime.config.KEY, inputs),
      own: ownButtons.handler,
      question: soundQuestion.handler,
      settings: app.settings,
    });
    unbindKeys = bindLauncherKeys(document, runtime.config.KEY, inputScopes);
    // Home is up: a running update install keeps these files (platform/tizen/saduUpdate.ts).
    updates.confirmStarted();
    const stopBoot = hotData?.stopBoot ?? startLauncherBoot(window, runtime, window.AeroStartup);
    if (import.meta.hot && hotData) {
      import.meta.hot.accept();
      import.meta.hot.prune(stopBoot);
      import.meta.hot.dispose(() => {
        hotData.apps = apps;
        hotData.inputs = inputs;
        hotData.homewatch = homewatch;
        hotData.nativeNavigation = nativeNavigation;
        hotData.clock = clock;
        hotData.preferences = settings;
        hotData.network = network;
        hotData.weather = weather;
        hotData.continueWatching = continueWatching;
        hotData.stopBoot = stopBoot;
        disposeWelcome();
        unbindKeys?.();
        app.dispose();
        dispose();
      });
    }
  } catch (error) {
    disposeWelcome();
    unbindKeys?.();
    disposeApp?.();
    dispose();
    throw error;
  }
};
// Building Home stops a modest TV for seconds: the greeting moves before that, never meanwhile (mountWelcome.tsx).
disposeWelcome = mountWelcome(document, {
  introduce:
    newTv && localStorage.getItem(DAY_SEEN) === null
      ? introduceDay({
          language: resolveSaduLanguage(
            settings.getSnapshot().language,
            navigator.languages?.length ? navigator.languages : [navigator.language],
          ),
          seen: () => localStorage.setItem(DAY_SEEN, "seen"),
        })
      : undefined,
  place: () => {
    const stand = document.querySelector('[data-home] [data-focused="true"]')?.getBoundingClientRect();
    return stand && stand.width > 0 ? [stand.left + stand.width / 2, stand.top + stand.height / 2] : undefined;
  },
  start: startLauncher,
  version: SDU_VERSION,
  wanted: () => !document.querySelector('#fireplace, body.tv, body.editing, [role="dialog"]'),
});
