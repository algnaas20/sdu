import { describe, expect, it, vi } from "vitest";

import { createLauncherUpdates, readRelease } from "../../services/createLauncherUpdates";

import {
  ANDROID_RELEASES,
  androidAssetUrl,
  createAndroidUpdates,
  readAndroidUpdateStatus,
} from "./createAndroidUpdates";

const release = (tag: string, asset: string, extra: object = {}) => ({
  tag_name: tag,
  draft: false,
  prerelease: false,
  assets: [{ name: asset, digest: "sha256:" + "a".repeat(64) }],
  ...extra,
});

describe("SDU Android updates", () => {
  it("takes the newest release that carries the apk and skips Samsung-only releases", () => {
    const list = [
      release("v1.0.7", "sdu-1.0.7.wgt"),
      release("v1.0.6", "sdu-android-1.0.6.apk", { draft: true }),
      release("v1.0.5", "sdu-android-1.0.5.apk"),
      release("v1.0.4", "sdu-android-1.0.4.apk"),
    ];
    expect(ANDROID_RELEASES.read(list)).toEqual({ version: "1.0.5", sha256: "a".repeat(64) });
    expect(ANDROID_RELEASES.read([release("v1.0.3", "other.apk")])).toBeNull();
    expect(ANDROID_RELEASES.read([release("android-v1.0.3", "sdu-android-1.0.3.apk")])).toBeNull();
    expect(ANDROID_RELEASES.read({})).toBeNull();
  });

  it("keeps Samsung TVs on releases that carry the Samsung package", () => {
    expect(readRelease(release("v1.0.1", "sdu-android-1.0.1.apk"))).toBeNull();
    expect(readRelease(release("v1.0.5", "sdu-1.0.5.wgt"))).toEqual({ version: "1.0.5", sha256: "a".repeat(64) });
  });

  it("downloads from the release page, installs and reads the status", async () => {
    const bridge = {
      updateFetch: vi.fn(),
      updateInstall: vi.fn(),
      updateStatus: () => JSON.stringify({ state: "ready", stage: "download", version: "1.0.1" }),
    };
    const { installer, version } = createAndroidUpdates(bridge);
    expect(version).toMatch(/^\d+\.\d+\.\d+$/);
    await installer.fetch("1.0.1", "ab");
    expect(bridge.updateFetch).toHaveBeenCalledWith("1.0.1", "ab");
    expect(androidAssetUrl("1.0.1")).toBe(
      "https://github.com/algnaas20/sdu/releases/download/v1.0.1/sdu-android-1.0.1.apk",
    );
    await installer.install("1.0.1");
    expect(bridge.updateInstall).toHaveBeenCalledWith("1.0.1");
    expect(await installer.status()).toEqual({ state: "ready", stage: "download", version: "1.0.1" });
    expect(readAndroidUpdateStatus("null")).toBeNull();
    expect(readAndroidUpdateStatus('{"state":"odd","version":"1"}')).toBeNull();
  });
  it("does not take a Samsung release remembered from before as an Android update", () => {
    localStorage.setItem("sdu.update.check", JSON.stringify({ latest: "1.0.4", sha256: "", attemptedAt: Date.now() }));
    const updates = createLauncherUpdates("1.0.0", undefined, {
      auto: () => false,
      playing: () => false,
      release: ANDROID_RELEASES,
    });
    expect(updates.getSnapshot().latestVersion).toBeNull();
    updates.dispose();
    localStorage.clear();
  });
});
