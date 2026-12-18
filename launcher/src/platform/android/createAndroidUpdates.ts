import type { SduReleaseSource, SduUpdateInstaller, SduUpdateStatus } from "../../contracts/updates";
import { readReleaseFor } from "../../services/createLauncherUpdates";
import { SDU_ANDROID_VERSION, SDU_REPOSITORY } from "../../shared/sduVersion";

// SDU for Android TV updates from its own releases in the same repository as the Samsung build: tag
// android-vX.Y.Z carrying sdu-android-X.Y.Z.apk, signed with the same key as the installed app.
export const ANDROID_TAG_PREFIX = "android-v";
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

// The newest Android release in the repository's list (newest first). Samsung releases stay "latest".
export const ANDROID_RELEASES: SduReleaseSource = {
  url: "https://api.github.com/repos/" + SDU_REPOSITORY + "/releases?per_page=30",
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
  /** Downloads the APK in the background and checks its sha256 when given. */
  updateFetch(url: string, sha256: string, version: string): void;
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
      bridge.updateFetch(androidAssetUrl(version), sha256, version);
      return Promise.resolve();
    },
    install(version) {
      bridge.updateInstall(version);
      return Promise.resolve();
    },
    status: () => Promise.resolve(readAndroidUpdateStatus(bridge.updateStatus())),
  };
  return { installer, release: ANDROID_RELEASES, version: SDU_ANDROID_VERSION };
};
