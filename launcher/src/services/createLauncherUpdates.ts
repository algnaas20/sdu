import type {
  LauncherUpdateCheck,
  LauncherUpdateInstall,
  LauncherUpdateNotice,
  LauncherUpdateSnapshot,
  SduRelease,
  SduReleaseSource,
  SduUpdateInstaller,
} from "../contracts/updates";
import { SDU_REPOSITORY } from "../shared/sduVersion";
import { createStore } from "../shared/state/createStore";

// The newest published (not draft, not pre-release) GitHub Release of SDU. It counts as an update only when its
// tag is a plain vX.Y.Z newer than SDU_VERSION and it carries the unsigned package sdu-X.Y.Z.wgt.
export const SDU_LATEST_URL = "https://api.github.com/repos/" + SDU_REPOSITORY + "/releases/latest";
// New keys: the old AeroTizen cache held launcher versions (3.x) that would read as an SDU update over 1.0.0.
const CACHE_KEY = "sdu.update.check";
const ACKNOWLEDGEMENT_KEY = "sdu.update.acknowledgement";
const FAILURES_KEY = "sdu.update.failures";
// A few requests a day stay far below GitHub's anonymous limit of 60 an hour per address.
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
// Keeps repeated presses of "Check for updates" from spending that limit.
const MANUAL_INTERVAL_MS = 60 * 1000;
const TIMEOUT_MS = 8000;
const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;
// The download waits a little after Home starts, so it never competes with the first frames.
const FETCH_DELAY_MS = 20000;
const POLL_MS = 3000;
/** The TV's shell is away for up to a minute after its helper restarts: keep asking this many times. */
const STATUS_TRIES = 25;
// After this many failed downloads of one version only a press in Home or Settings tries again.
const MAX_AUTO_FETCHES = 3;
// Automatic mode installs only after Home has been left alone this long with nothing playing.
const AUTO_IDLE_MS = 5 * 60 * 1000;
// The start confirmation the install job waits for (90 s): tries at 3, 8, 15, 25, 40, 60, 72 and 82 s after start,
// while the root shell comes back with the restarted Watcher.
const CONFIRM_DELAYS_MS = [3000, 5000, 7000, 10000, 15000, 20000, 12000, 10000];
// An install that failed at one of these stages is not tried again by itself (no new download, no automatic
// install): only a press does. Without this a rolled-back release would restart Home again and again.
const FINAL_STAGES = ["space", "unpack", "check", "label", "swap", "rollback", "pc", "interrupted", "allow"];
const CHECK_FAILED = "Could not check SDU releases";
const VERSION = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/;
const DIGEST = /^sha256:([0-9a-f]{64})$/;
const HEX = /^[0-9a-f]{64}$/;

const isVersion = (value: unknown): value is string => typeof value === "string" && VERSION.test(value);

const isNewer = (candidate: string, current: string) => {
  const left = candidate.split(".").map(Number);
  const right = current.split(".").map(Number);
  const different = left.findIndex((part, index) => part !== right[index]);
  return different !== -1 && left[different] > right[different];
};

const readStored = (key: string) => {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || "null");
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
};

const saveStored = (key: string, value: object) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Keep the notice usable in this session when storage is unavailable.
  }
};

type Release = SduRelease;

// The package name the release must carry (platform/tizen/saduUpdate.ts downloads it by this name).
export const releaseAssetName = (version: string) => "sdu-" + version + ".wgt";

// A release of one TV type: its tag is <prefix>X.Y.Z and it carries assetName(X.Y.Z).
export const readReleaseFor =
  (prefix: string, assetName: (version: string) => string) =>
  (value: unknown): Release | null => {
    if (
      !value ||
      typeof value !== "object" ||
      !("tag_name" in value) ||
      typeof value.tag_name !== "string" ||
      !value.tag_name.startsWith(prefix) ||
      ("draft" in value && value.draft !== false) ||
      ("prerelease" in value && value.prerelease !== false) ||
      !("assets" in value) ||
      !Array.isArray(value.assets)
    ) {
      return null;
    }
    const version = value.tag_name.slice(prefix.length);
    if (!isVersion(version)) {
      return null;
    }
    const asset = (value.assets as unknown[]).find(
      (item): item is { digest?: unknown; name: string } =>
        !!item && typeof item === "object" && "name" in item && item.name === assetName(version),
    );
    if (!asset) {
      return null;
    }
    // GitHub reports "sha256:<hex>" for release assets; without it the TV reads the .sha256 file of the release.
    const digest = asset.digest;
    const match = typeof digest === "string" ? DIGEST.exec(digest) : null;
    return { version, sha256: match ? match[1] : "" };
  };

export const readRelease = readReleaseFor("v", releaseAssetName);

const SAMSUNG_RELEASES: SduReleaseSource = { url: SDU_LATEST_URL, read: readRelease };

const createReleaseRequest = (source: SduReleaseSource) => {
  // Chromium 63 can cancel XMLHttpRequest but has no AbortController for fetch.
  const request = new XMLHttpRequest();
  return {
    read: () =>
      new Promise<Release | null>((resolve, reject) => {
        const fail = () => reject(new Error(CHECK_FAILED));
        request.open("GET", source.url);
        request.timeout = TIMEOUT_MS;
        request.responseType = "json";
        request.onload = () => {
          // A repository without any release answers 404: there is no update, the check itself worked.
          if (request.status === HTTP_NOT_FOUND) {
            resolve(null);
          } else if (request.status === HTTP_OK) {
            resolve(source.read(request.response));
          } else {
            fail();
          }
        };
        request.onerror = request.ontimeout = request.onabort = fail;
        request.send();
      }),
    abort: () => request.abort(),
  };
};

type ReleaseRequest = ReturnType<typeof createReleaseRequest>;

export interface LauncherUpdates extends LauncherUpdateNotice {
  check(): Promise<void>;
  // Called once this Home is up: tells a running install job that the new version started.
  confirmStarted(): void;
  dispose(): void;
}

export interface LauncherUpdateOptions {
  // True when the owner chose automatic installs in About.
  auto(): boolean;
  // False while Home cannot draw its cards: such a start is not confirmed, so the old version comes back.
  healthy?(): boolean;
  // True while something plays inside Home (HDMI preview, Fireplace, a video).
  playing(): boolean;
  // Where this TV type finds its releases; Samsung's by default.
  release?: SduReleaseSource;
  // True while Home is hidden by the TV's own idle screen and by nothing else (Android).
  resting?(): boolean;
}

const MANUAL_ONLY: LauncherUpdateOptions = { auto: () => false, playing: () => false };

export const createLauncherUpdates = (
  installedVersion: string,
  installer?: SduUpdateInstaller,
  options: LauncherUpdateOptions = MANUAL_ONLY,
): LauncherUpdates => {
  // Another TV type's releases (Android) keep their own remembered check, notice and failures.
  const storage = (key: string) => (options.release ? key + ":" + options.release.url : key);
  const cacheKey = storage(CACHE_KEY);
  const acknowledgementKey = storage(ACKNOWLEDGEMENT_KEY);
  const failuresKey = storage(FAILURES_KEY);
  const cached = readStored(cacheKey);
  const storedAck = readStored(acknowledgementKey);
  const storedFailures = readStored(failuresKey);
  let latest: Release | null =
    cached && "latest" in cached && isVersion(cached.latest)
      ? {
          version: cached.latest,
          // A digest that is not plain hex is dropped; the TV then reads the release's .sha256 file.
          sha256:
            "sha256" in cached && typeof cached.sha256 === "string" && HEX.test(cached.sha256) ? cached.sha256 : "",
        }
      : null;
  let attemptedAt =
    cached && "attemptedAt" in cached && typeof cached.attemptedAt === "number" ? cached.attemptedAt : 0;
  let acknowledged =
    storedAck &&
    "installedVersion" in storedAck &&
    isVersion(storedAck.installedVersion) &&
    "latestVersion" in storedAck &&
    isVersion(storedAck.latestVersion)
      ? { installedVersion: storedAck.installedVersion, latestVersion: storedAck.latestVersion }
      : null;
  let failures =
    storedFailures &&
    "version" in storedFailures &&
    isVersion(storedFailures.version) &&
    "count" in storedFailures &&
    typeof storedFailures.count === "number"
      ? { version: storedFailures.version, count: storedFailures.count }
      : { version: "", count: 0 };
  let request: ReleaseRequest | undefined;
  let disposed = false;
  let manual: LauncherUpdateCheck = "idle";
  let install: LauncherUpdateInstall = "none";
  let installAfterFetch = false;
  let fetchTimer = 0;
  let pollTimer = 0;
  let autoTimer = 0;
  let autoArmed = false;
  let confirmTimer = 0;
  let syncing = false;
  let statusMisses = 0;

  const latestVersion = () =>
    latest && isVersion(installedVersion) && isNewer(latest.version, installedVersion) ? latest.version : null;
  const snapshot = (): LauncherUpdateSnapshot => {
    const version = latestVersion();
    // Reading one update in About does not silence a later one: any tag newer than the read one shows again.
    const unread = Boolean(version && (!acknowledged || isNewer(version, acknowledged.latestVersion)));
    return {
      check: manual,
      install: version ? install : "none",
      installedVersion,
      latestVersion: version,
      releaseNotes: [],
      unread,
    };
  };
  const store = createStore(snapshot());
  const refresh = () => {
    const next = snapshot();
    const current = store.getSnapshot();
    // An unchanged result does not re-render the header or Settings.
    if (
      next.check !== current.check ||
      next.install !== current.install ||
      next.latestVersion !== current.latestVersion ||
      next.unread !== current.unread
    ) {
      store.set(next);
    }
  };
  const publish = (check: LauncherUpdateCheck) => {
    manual = check;
    refresh();
  };
  const setInstall = (next: LauncherUpdateInstall) => {
    install = next;
    if (next !== "ready") {
      disarmAuto();
    }
    refresh();
  };
  // Automatic mode: while a download waits, any key, touch or return to Home starts the quiet time again.
  const autoReset = () => {
    window.clearTimeout(autoTimer);
    autoTimer = window.setTimeout(autoFire, AUTO_IDLE_MS);
  };
  const disarmAuto = () => {
    window.clearTimeout(autoTimer);
    autoTimer = 0;
    if (autoArmed) {
      autoArmed = false;
      window.removeEventListener("keydown", autoReset, true);
      window.removeEventListener("pointerdown", autoReset, true);
      document.removeEventListener("visibilitychange", autoReset);
    }
  };
  const armAuto = () => {
    if (autoArmed || disposed) {
      return;
    }
    autoArmed = true;
    window.addEventListener("keydown", autoReset, true);
    window.addEventListener("pointerdown", autoReset, true);
    document.addEventListener("visibilitychange", autoReset);
    autoReset();
  };
  function autoFire() {
    autoTimer = 0;
    const release = latest;
    if (disposed || install !== "ready" || !release || !latestVersion()) {
      disarmAuto();
    } else if (!options.auto() || (document.hidden && !options.resting?.()) || options.playing()) {
      autoReset();
    } else {
      startInstall(release.version);
    }
  }
  const failuresFor = (version: string) => (failures.version === version ? failures.count : 0);
  const countFailure = (version: string) => {
    failures = { version, count: failuresFor(version) + 1 };
    saveStored(failuresKey, failures);
  };
  const clearTimers = () => {
    window.clearTimeout(fetchTimer);
    window.clearTimeout(pollTimer);
    fetchTimer = pollTimer = 0;
    disarmAuto();
  };
  const poll = () => {
    window.clearTimeout(pollTimer);
    // Only while Home is on screen: a hidden Home reads the state again when it comes back.
    pollTimer = window.setTimeout(() => {
      pollTimer = 0;
      if (!document.hidden) {
        void sync();
      }
    }, POLL_MS);
  };
  const startFetch = (release: Release) => {
    if (!installer || disposed) {
      return;
    }
    setInstall("downloading");
    const failed = () => {
      installAfterFetch = false;
      setInstall("unavailable");
    };
    try {
      installer.fetch(release.version, release.sha256).then(poll, failed);
    } catch {
      failed();
    }
  };
  const startInstall = (version: string) => {
    if (!installer || disposed) {
      return;
    }
    installAfterFetch = false;
    setInstall("installing");
    try {
      installer.install(version).then(poll, () => setInstall("unavailable"));
    } catch {
      setInstall("unavailable");
    }
  };
  // Reads what the TV holds for the newest version and moves the download or the install on.
  const sync = async (freshCheck = false) => {
    const release = latest;
    if (!installer || disposed || syncing || !release || !latestVersion()) {
      return;
    }
    syncing = true;
    let status;
    try {
      status = await installer.status();
    } catch {
      status = undefined;
    } finally {
      syncing = false;
    }
    if (disposed || latest !== release) {
      return;
    }
    if (status === undefined) {
      setInstall("unavailable");
      statusMisses += 1;
      if (statusMisses < STATUS_TRIES) {
        poll();
      }
      return;
    }
    statusMisses = 0;
    const own = status && status.version === release.version ? status : null;
    if (!own && (status?.state === "downloading" || status?.state === "installing")) {
      // A job for another version still runs and holds the lock: wait for it instead of starting one that
      // would only find the lock taken.
      poll();
    } else if (own?.state === "downloading" || own?.state === "installing") {
      setInstall(own.state);
      poll();
    } else if (own?.state === "ready") {
      if (installAfterFetch) {
        startInstall(release.version);
      } else {
        setInstall("ready");
        armAuto();
      }
    } else if (own?.state === "failed" && own.stage === "pc") {
      installAfterFetch = false;
      setInstall("pconly");
    } else if (own?.state === "failed" || own?.state === "installed") {
      // "installed" while this Home still runs the old version means the new one did not take.
      if (install === "downloading" || install === "installing") {
        countFailure(release.version);
      }
      installAfterFetch = false;
      setInstall(own.stage === "allow" ? "notallowed" : "failed");
      // A failed download is tried again once per real check, a few times per version; a failed install is not.
      const final = own.state === "installed" || FINAL_STAGES.includes(own.stage);
      if (freshCheck && !final && failuresFor(release.version) < MAX_AUTO_FETCHES) {
        startFetch(release);
      }
    } else if (failuresFor(release.version) < MAX_AUTO_FETCHES && !fetchTimer) {
      setInstall("none");
      fetchTimer = window.setTimeout(() => {
        fetchTimer = 0;
        startFetch(release);
      }, FETCH_DELAY_MS);
    } else if (failuresFor(release.version) >= MAX_AUTO_FETCHES) {
      setInstall("failed");
    }
  };
  // After a check from Settings, an update shows its own notice; otherwise confirm the version is current.
  const settledCheck = (): LauncherUpdateCheck => (latestVersion() ? "idle" : "current");
  const run = async (intervalMs: number, fromSettings: boolean) => {
    const now = Date.now();
    if (disposed || request || !isVersion(installedVersion)) {
      return;
    }
    if (now >= attemptedAt && now - attemptedAt < intervalMs) {
      if (fromSettings) {
        // Checked moments ago. Report that result instead of asking GitHub again.
        publish(settledCheck());
      }
      await sync();
      return;
    }
    if (fromSettings) {
      publish("checking");
    }
    attemptedAt = now;
    saveStored(cacheKey, { latest: latest?.version ?? null, sha256: latest?.sha256 ?? "", attemptedAt });
    try {
      request = createReleaseRequest(options.release ?? SAMSUNG_RELEASES);
      const found = await request.read();
      if (!disposed) {
        if (found?.version !== latest?.version) {
          // A press for one version never installs another without a new press.
          clearTimers();
          install = "none";
          installAfterFetch = false;
        }
        latest = found;
        saveStored(cacheKey, { latest: latest?.version ?? null, sha256: latest?.sha256 ?? "", attemptedAt });
        publish(manual === "checking" ? settledCheck() : manual);
      }
    } catch {
      // Keep the last known result. A failed request also waits for the next interval.
      if (manual === "checking" && !disposed) {
        publish("failed");
      }
    } finally {
      request = undefined;
    }
    await sync(true);
  };
  return {
    getSnapshot: store.getSnapshot,
    subscribe: store.subscribe,
    acknowledge() {
      const { latestVersion: version, unread } = store.getSnapshot();
      if (version && unread) {
        acknowledged = { installedVersion, latestVersion: version };
        saveStored(acknowledgementKey, acknowledged);
        store.set(snapshot());
      }
    },
    check: () => run(CHECK_INTERVAL_MS, false),
    confirmStarted() {
      if (!installer || !isVersion(installedVersion)) {
        return;
      }
      const attempt = (index: number) => {
        confirmTimer = window.setTimeout(() => {
          confirmTimer = 0;
          if (disposed) {
            return;
          }
          const retry = () => {
            if (index + 1 < CONFIRM_DELAYS_MS.length) {
              attempt(index + 1);
            }
          };
          if (options.healthy?.() === false) {
            retry();
            return;
          }
          try {
            installer.confirm(installedVersion).catch(retry);
          } catch {
            retry();
          }
        }, CONFIRM_DELAYS_MS[index]);
      };
      window.clearTimeout(confirmTimer);
      attempt(0);
    },
    checkNow() {
      if (request) {
        // A background check is already running. Show its result when it finishes.
        publish("checking");
        return;
      }
      void run(MANUAL_INTERVAL_MS, true);
    },
    install() {
      const release = latest;
      if (!release || !latestVersion() || !installer) {
        return;
      }
      if (install === "ready") {
        startInstall(release.version);
      } else if (install === "downloading") {
        // On its way already: it goes in as soon as it is here.
        installAfterFetch = true;
      } else if (install === "none" || install === "failed" || install === "notallowed") {
        // A press always tries again, also after the automatic attempts ran out.
        window.clearTimeout(fetchTimer);
        fetchTimer = 0;
        installAfterFetch = true;
        startFetch(release);
      }
    },
    dispose() {
      disposed = true;
      clearTimers();
      // The start confirmation outlives a version change (a newer release found by the first check): only
      // disposing this Home stops it.
      window.clearTimeout(confirmTimer);
      request?.abort();
    },
  };
};
