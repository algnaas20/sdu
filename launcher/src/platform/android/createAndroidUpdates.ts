import type { SduReleaseSource, SduUpdateInstaller, SduUpdateStatus } from "../../contracts/updates";
import { readReleaseFor } from "../../services/createLauncherUpdates";
import { SDU_REPOSITORY, SDU_VERSION } from "../../shared/sduVersion";

// SDU for Android TV shares the Samsung build's releases and numbers: release vX.Y.Z carries
// sdu-android-X.Y.Z.apk next to the Samsung package, signed with the same key as the installed app. A release
// without the apk (a Samsung-only fix) is skipped.
export const ANDROID_TAG_PREFIX = "v";
export const androidAssetName = (version: string) => "sdu-android-" + version + ".apk";
export const androidAssetUrl = (version: string) =>
  "https://github.com/" +
  SDU_REPOSITORY +
  "/releases/download/" +
  ANDROID_TAG_PREFIX +
  version +
  "/" +
  androidAssetName(version);

const readAndroidRelease = readReleaseFor(ANDROID_TAG_PREFIX, androidAssetName);

// The newest release that carries the apk, among the repository's last 100 releases (newest first).
export const ANDROID_RELEASES: SduReleaseSource = {
  url: "https://api.github.com/repos/" + SDU_REPOSITORY + "/releases?per_page=100",
  read(value) {
    if (!Array.isArray(value)) {
      return null;
    }
    for (const item of value as unknown[]) {
      const release = readAndroidRelease(item);
      if (release) {
        return release;
      }
    }
    return null;
  },
};

export interface AndroidUpdateBridge {
  /**
   * Downloads sdu-android-<version>.apk of this repository in the background (the address is built in the app) and
   * checks its sha256: this digest, or the release's .sha256 file when it is empty.
   */
  updateFetch(version: string, sha256: string): void;
  /** Installs the downloaded APK through the TV's ADB service; SDU closes and opens again on the new version. */
  updateInstall(version: string): void;
  /** JSON `{ state, stage, version }` of the last download or install, or "null". */
  updateStatus(): string;
}

const STATES = new Set(["downloading", "ready", "installing", "installed", "failed"]);

export const readAndroidUpdateStatus = (text: string): SduUpdateStatus | null => {
  try {
    const row = JSON.parse(text) as Record<string, unknown> | null;
    if (!row || typeof row.state !== "string" || !STATES.has(row.state) || typeof row.version !== "string") {
      return null;
    }
    return {
      state: row.state as SduUpdateStatus["state"],
      stage: typeof row.stage === "string" ? row.stage : "",
      version: row.version,
    };
  } catch {
    return null;
  }
};

export const createAndroidUpdates = (bridge: AndroidUpdateBridge) => {
  const installer: SduUpdateInstaller = {
    // Android replaces the app in one step; there is no job waiting for the new Home to answer.
    confirm: () => Promise.resolve(),
    fetch(version, sha256) {
      bridge.updateFetch(version, sha256);
      return Promise.resolve();
    },
    install(version) {
      bridge.updateInstall(version);
      return Promise.resolve();
    },
    status: () => Promise.resolve(readAndroidUpdateStatus(bridge.updateStatus())),
  };
  return { installer, release: ANDROID_RELEASES, version: SDU_VERSION };
};
