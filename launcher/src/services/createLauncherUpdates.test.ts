import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { SduUpdateInstaller, SduUpdateStatus } from "../contracts/updates";
import { SDU_VERSION } from "../shared/sduVersion";

import { createLauncherUpdates, readRelease, SDU_LATEST_URL } from "./createLauncherUpdates";

const opened: string[] = [];
let release: unknown = null;
let status = 200;
const SHA = "a".repeat(64);

class FakeRequest {
  status = 0;
  response: unknown = null;
  timeout = 0;
  responseType = "";
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  onabort: (() => void) | null = null;
  open(_method: string, url: string) {
    opened.push(url);
  }
  send() {
    queueMicrotask(() => {
      this.status = status;
      this.response = release;
      this.onload?.();
    });
  }
  abort() {
    this.onabort?.();
  }
}

const published = (version: string, asset = "sdu-" + version + ".wgt", digest: unknown = "sha256:" + SHA) => ({
  tag_name: "v" + version,
  draft: false,
  prerelease: false,
  assets: [{ name: asset + ".sha256" }, { name: asset, digest }],
});

// A TV whose root shell answers like platform/tizen/saduUpdate.ts: status file, detached fetch and install.
const fakeTv = (initial: SduUpdateStatus | null | undefined = null) => {
  let current: SduUpdateStatus | null | undefined = initial;
  const installer = {
    fetch: vi.fn((version: string) => {
      current = { state: "downloading", version, stage: "fetch" };
      return Promise.resolve();
    }),
    install: vi.fn((version: string) => {
      current = { state: "installing", version, stage: "unpack" };
      return Promise.resolve();
    }),
    confirm: vi.fn(() => Promise.resolve()),
    status: vi.fn(() => Promise.resolve(current)),
  } satisfies SduUpdateInstaller;
  return { installer, set: (next: SduUpdateStatus | null | undefined) => (current = next) };
};

const flush = async () => {
  for (let i = 0; i < 10; i++) {
    await Promise.resolve();
  }
};

beforeEach(() => {
  opened.length = 0;
  release = null;
  status = 200;
  localStorage.clear();
  vi.stubGlobal("XMLHttpRequest", FakeRequest);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test("reads the SDU repository's latest release and compares it with the SDU version, not the app version", async () => {
  expect(SDU_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  expect(SDU_LATEST_URL).toBe("https://api.github.com/repos/algnaas20/sdu/releases/latest");
  // Newer than this version whatever its number is, and only by the numbers, not by the letters: 2.10.0 after 2.9.0.
  const [major, minor] = SDU_VERSION.split(".").map(Number);
  const newer = `${major}.${minor + 10}.0`;
  release = published(newer);
  const updates = createLauncherUpdates(SDU_VERSION);
  await updates.check();
  expect(opened).toEqual([SDU_LATEST_URL]);
  expect(updates.getSnapshot()).toMatchObject({ installedVersion: SDU_VERSION, latestVersion: newer, unread: true });
  updates.acknowledge();
  expect(updates.getSnapshot()).toMatchObject({ latestVersion: newer, unread: false });
  updates.dispose();
});

test("a release counts only with a plain vX.Y.Z tag and its own sdu-X.Y.Z.wgt package", () => {
  expect(readRelease(published("1.2.0"))).toEqual({ version: "1.2.0", sha256: SHA });
  expect(readRelease(published("1.2.0", "sdu-1.2.0.wgt", null))).toEqual({ version: "1.2.0", sha256: "" });
  expect(readRelease(published("1.2.0", "sdu-1.1.0.wgt"))).toBeNull();
  expect(readRelease({ ...published("1.2.0"), tag_name: "launcher-v1.2.0" })).toBeNull();
  expect(readRelease({ ...published("1.2.0"), tag_name: "v1.2.0-rc1" })).toBeNull();
  expect(readRelease({ ...published("1.2.0"), draft: true })).toBeNull();
  expect(readRelease({ ...published("1.2.0"), prerelease: true })).toBeNull();
  expect(readRelease({ ...published("1.2.0"), assets: [] })).toBeNull();
});

test("the same or an older release is no update, and a repository without releases stays silent", async () => {
  release = published("1.0.0");
  const current = createLauncherUpdates("1.0.0");
  await current.check();
  expect(current.getSnapshot()).toMatchObject({ latestVersion: null, unread: false, install: "none" });
  current.dispose();

  localStorage.clear();
  status = 404;
  const missing = createLauncherUpdates("1.0.0");
  missing.checkNow();
  await flush();
  expect(missing.getSnapshot()).toMatchObject({ latestVersion: null, check: "current" });
  missing.dispose();
});

test("an AeroTizen result cached by the old build does not show as an SDU update", () => {
  localStorage.setItem(
    "aerotizen.launcherUpdate.check",
    JSON.stringify({ latest: "3.7.0", notes: [], attemptedAt: Date.now() }),
  );
  const updates = createLauncherUpdates("1.0.0");
  expect(updates.getSnapshot()).toMatchObject({ latestVersion: null, unread: false });
  updates.dispose();
});

test("a newer release after the last one was read shows again, and an unchanged check publishes nothing", async () => {
  release = published("1.1.0");
  const first = createLauncherUpdates("1.0.0");
  await first.check();
  first.acknowledge();
  expect(first.getSnapshot()).toMatchObject({ latestVersion: "1.1.0", unread: false });
  first.dispose();

  localStorage.setItem("sdu.update.check", JSON.stringify({ latest: "1.1.0", attemptedAt: 0 }));
  release = published("1.2.0");
  const later = createLauncherUpdates("1.0.0");
  expect(later.getSnapshot()).toMatchObject({ latestVersion: "1.1.0", unread: false });
  await later.check();
  expect(later.getSnapshot()).toMatchObject({ latestVersion: "1.2.0", unread: true });
  later.dispose();

  const changed = vi.fn();
  const again = createLauncherUpdates("1.0.0");
  again.subscribe(changed);
  localStorage.setItem("sdu.update.check", JSON.stringify({ latest: "1.2.0", attemptedAt: 0 }));
  await again.check();
  expect(changed).not.toHaveBeenCalled();
  again.dispose();
});

test("a rooted TV downloads the update by itself, then OK installs it", async () => {
  vi.useFakeTimers();
  release = published("1.1.0");
  const tv = fakeTv();
  const updates = createLauncherUpdates("1.0.0", tv.installer);
  await updates.check();
  await flush();
  expect(tv.installer.fetch).not.toHaveBeenCalled();
  // The download waits 20 s after Home starts.
  await vi.advanceTimersByTimeAsync(20000);
  expect(tv.installer.fetch).toHaveBeenCalledWith("1.1.0", SHA);
  expect(updates.getSnapshot().install).toBe("downloading");

  tv.set({ state: "ready", version: "1.1.0", stage: "" });
  await vi.advanceTimersByTimeAsync(3000);
  expect(updates.getSnapshot().install).toBe("ready");

  updates.install();
  expect(tv.installer.install).toHaveBeenCalledWith("1.1.0");
  expect(updates.getSnapshot().install).toBe("installing");
  updates.dispose();
});

test("without a root shell the update only tells; a release that changes config.xml needs the PC", async () => {
  release = published("1.1.0");
  const noShell = fakeTv();
  noShell.set(undefined);
  const none = createLauncherUpdates("1.0.0", noShell.installer);
  await none.check();
  await flush();
  expect(none.getSnapshot()).toMatchObject({ latestVersion: "1.1.0", install: "unavailable" });
  none.install();
  none.dispose();

  localStorage.clear();
  const tv = fakeTv({ state: "failed", version: "1.1.0", stage: "pc" });
  const pc = createLauncherUpdates("1.0.0", tv.installer);
  await pc.check();
  await flush();
  expect(pc.getSnapshot().install).toBe("pconly");
  pc.install();
  expect(tv.installer.install).not.toHaveBeenCalled();
  expect(tv.installer.fetch).not.toHaveBeenCalled();
  pc.dispose();
});

test("failed downloads stop after three tries of one version; a press always tries again and then installs", async () => {
  vi.useFakeTimers();
  release = published("1.1.0");
  localStorage.setItem("sdu.update.failures", JSON.stringify({ version: "1.1.0", count: 3 }));
  const tv = fakeTv({ state: "failed", version: "1.1.0", stage: "download" });
  const updates = createLauncherUpdates("1.0.0", tv.installer);
  await updates.check();
  await vi.advanceTimersByTimeAsync(60000);
  expect(tv.installer.fetch).not.toHaveBeenCalled();
  expect(updates.getSnapshot().install).toBe("failed");

  updates.install();
  expect(tv.installer.fetch).toHaveBeenCalledTimes(1);
  tv.set({ state: "ready", version: "1.1.0", stage: "" });
  await vi.advanceTimersByTimeAsync(3000);
  // The press asked for an install, so a finished download goes straight on.
  expect(tv.installer.install).toHaveBeenCalledWith("1.1.0");
  updates.dispose();
});

test("a failed download is counted and tried again on the next real check", async () => {
  vi.useFakeTimers();
  release = published("1.1.0");
  const tv = fakeTv();
  const updates = createLauncherUpdates("1.0.0", tv.installer);
  await updates.check();
  await vi.advanceTimersByTimeAsync(20000);
  tv.set({ state: "failed", version: "1.1.0", stage: "verify" });
  await vi.advanceTimersByTimeAsync(3000);
  expect(updates.getSnapshot().install).toBe("failed");
  expect(JSON.parse(localStorage.getItem("sdu.update.failures") || "{}")).toEqual({ version: "1.1.0", count: 1 });
  updates.dispose();

  localStorage.setItem("sdu.update.check", JSON.stringify({ latest: "1.1.0", sha256: SHA, attemptedAt: 0 }));
  const later = createLauncherUpdates("1.0.0", tv.installer);
  await later.check();
  await flush();
  expect(tv.installer.fetch).toHaveBeenCalledTimes(2);
  later.dispose();
});

test("a job of an older version that still runs is waited for, not raced", async () => {
  vi.useFakeTimers();
  release = published("1.2.0");
  const tv = fakeTv({ state: "downloading", version: "1.1.0", stage: "fetch" });
  const updates = createLauncherUpdates("1.0.0", tv.installer);
  await updates.check();
  await vi.advanceTimersByTimeAsync(30000);
  expect(tv.installer.fetch).not.toHaveBeenCalled();
  tv.set({ state: "ready", version: "1.1.0", stage: "" });
  await vi.advanceTimersByTimeAsync(3000 + 20000);
  expect(tv.installer.fetch).toHaveBeenCalledWith("1.2.0", SHA);
  updates.dispose();
});

test("a stored digest that is not hex is dropped, and a press for one version never installs the next", async () => {
  vi.useFakeTimers();
  localStorage.setItem(
    "sdu.update.check",
    JSON.stringify({ latest: "1.1.0", sha256: "x'; reboot", attemptedAt: Date.now() }),
  );
  const tv = fakeTv({ state: "failed", version: "1.1.0", stage: "download" });
  const updates = createLauncherUpdates("1.0.0", tv.installer);
  await updates.check();
  await flush();
  updates.install();
  expect(tv.installer.fetch).toHaveBeenCalledWith("1.1.0", "");

  // While 1.1.0 downloads after the press, a newer release appears.
  vi.setSystemTime(Date.now() + 7 * 60 * 60 * 1000);
  release = published("1.2.0");
  await updates.check();
  tv.set({ state: "ready", version: "1.2.0", stage: "" });
  await vi.advanceTimersByTimeAsync(3000);
  expect(updates.getSnapshot()).toMatchObject({ latestVersion: "1.2.0", install: "ready" });
  expect(tv.installer.install).not.toHaveBeenCalled();
  updates.dispose();
});

const readyTv = async (auto: boolean, playing = () => false) => {
  vi.useFakeTimers();
  release = published("1.1.0");
  const tv = fakeTv({ state: "ready", version: "1.1.0", stage: "" });
  const updates = createLauncherUpdates("1.0.0", tv.installer, { auto: () => auto, playing });
  await updates.check();
  await flush();
  expect(updates.getSnapshot().install).toBe("ready");
  return { tv, updates };
};

test("manual mode never installs by itself", async () => {
  const { tv, updates } = await readyTv(false);
  await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
  expect(tv.installer.install).not.toHaveBeenCalled();
  updates.dispose();
});

test("automatic mode installs after five quiet minutes, and a key starts the wait again", async () => {
  const { tv, updates } = await readyTv(true);
  await vi.advanceTimersByTimeAsync(4 * 60 * 1000);
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft" }));
  await vi.advanceTimersByTimeAsync(4 * 60 * 1000);
  expect(tv.installer.install).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(60 * 1000);
  expect(tv.installer.install).toHaveBeenCalledWith("1.1.0");
  updates.dispose();
});

test("automatic mode waits while something plays or Home is hidden", async () => {
  let playing = true;
  const { tv, updates } = await readyTv(true, () => playing);
  await vi.advanceTimersByTimeAsync(20 * 60 * 1000);
  expect(tv.installer.install).not.toHaveBeenCalled();
  playing = false;
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
  expect(tv.installer.install).not.toHaveBeenCalled();
  hidden.mockRestore();
  await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
  expect(tv.installer.install).toHaveBeenCalledTimes(1);
  updates.dispose();
});

test("an install that rolled back or was cut off starts no new download and no automatic install", async () => {
  for (const stage of ["rollback", "interrupted", "check", "swap"]) {
    vi.useFakeTimers();
    localStorage.clear();
    release = published("1.1.0");
    const tv = fakeTv({ state: "failed", version: "1.1.0", stage });
    const updates = createLauncherUpdates("1.0.0", tv.installer, { auto: () => true, playing: () => false });
    await updates.check();
    await vi.advanceTimersByTimeAsync(60 * 60 * 1000);
    expect(updates.getSnapshot().install).toBe("failed");
    expect(tv.installer.fetch).not.toHaveBeenCalled();
    expect(tv.installer.install).not.toHaveBeenCalled();
    // A press still tries again.
    updates.install();
    expect(tv.installer.fetch).toHaveBeenCalledTimes(1);
    updates.dispose();
    vi.useRealTimers();
  }
});

test("a newer release found by the first check does not cancel the start confirmation", async () => {
  vi.useFakeTimers();
  localStorage.setItem("sdu.update.check", JSON.stringify({ latest: "1.0.1", attemptedAt: 0 }));
  release = published("1.0.2");
  const tv = fakeTv();
  const updates = createLauncherUpdates("1.0.1", tv.installer);
  void updates.check();
  updates.confirmStarted();
  await vi.advanceTimersByTimeAsync(3000);
  expect(updates.getSnapshot().latestVersion).toBe("1.0.2");
  expect(tv.installer.confirm).toHaveBeenCalledWith("1.0.1");
  updates.dispose();
});

test("a started Home confirms its version once, with retries when the root shell does not answer", async () => {
  vi.useFakeTimers();
  const tv = fakeTv();
  tv.installer.confirm.mockRejectedValueOnce(new Error("busy"));
  const updates = createLauncherUpdates("1.0.0", tv.installer);
  updates.confirmStarted();
  await vi.advanceTimersByTimeAsync(2999);
  expect(tv.installer.confirm).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(tv.installer.confirm).toHaveBeenCalledWith("1.0.0");
  await vi.advanceTimersByTimeAsync(5000);
  expect(tv.installer.confirm).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(120000);
  expect(tv.installer.confirm).toHaveBeenCalledTimes(2);
  updates.dispose();
});

test("a Home that cannot draw its cards is not confirmed, so the version before it comes back", async () => {
  vi.useFakeTimers();
  const tv = fakeTv();
  let healthy = false;
  const updates = createLauncherUpdates("1.0.0", tv.installer, {
    auto: () => false,
    healthy: () => healthy,
    playing: () => false,
  });
  updates.confirmStarted();
  await vi.advanceTimersByTimeAsync(60000);
  expect(tv.installer.confirm).not.toHaveBeenCalled();
  // Cards that came back in time are worth keeping.
  healthy = true;
  await vi.advanceTimersByTimeAsync(22000);
  expect(tv.installer.confirm).toHaveBeenCalledTimes(1);
  updates.dispose();
});
