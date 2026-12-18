import { describe, expect, it } from "vitest";

import { DEFAULT_SETTINGS } from "../../services/preferences/defaults";
import { normalizeSettings } from "../../services/preferences/normalizeSettings";

import { parseSaduHealth, runningApps } from "./saduMaintenance";

const LIST = [
  "\tDclHome001.Home (1201)",
  "\tAbCdEfGhIj.Emby (1302)",
  "\torg.tizen.netflix-app (1403)",
  "\tcom.samsung.tv.csfs (1504)",
  "\tDclHome001.Watcher (1605)",
].join("\n");

describe("system status", () => {
  it("reads memory, the watcher heartbeat and the apps it may close", () => {
    const health = parseSaduHealth("1812000\n716800\n--sadu--\n4\n--sadu--\n" + LIST);
    expect(health).toEqual({
      availableMb: 700,
      totalMb: 1770,
      watcher: true,
      background: ["AbCdEfGhIj.Emby", "org.tizen.netflix-app"],
    });
  });

  it("reports a silent watcher and refuses unreadable memory", () => {
    expect(parseSaduHealth("1812000\n716800\n--sadu--\n95\n--sadu--\n")?.watcher).toBe(false);
    expect(parseSaduHealth("--sadu--\n4\n--sadu--\n")).toBeUndefined();
  });

  it("reads the processor use and ignores a missing or odd figure", () => {
    const base = "1812000\n716800\n--sadu--\n4\n--sadu--\n" + LIST + "\n--sadu--\n";
    expect(parseSaduHealth(base + "37\n")?.cpu).toBe(37);
    expect(parseSaduHealth(base)?.cpu).toBeUndefined();
    expect(parseSaduHealth(base + "250\n")?.cpu).toBeUndefined();
  });

  it("lists running apps from app_launcher -S", () => {
    expect(runningApps(LIST)).toHaveLength(5);
  });
});

describe("new settings", () => {
  it("keeps only offered close limits and sleep timers", () => {
    const locale = { timeFormat: () => "24" as const, tempUnit: () => "C" as const };
    const loaded = (data: Record<string, unknown>) =>
      normalizeSettings(data, DEFAULT_SETTINGS, locale, { MIN: 0, MAX: 100 });
    expect(loaded({ saduBackgroundCloseHours: 8 }).saduBackgroundCloseHours).toBe(8);
    expect(loaded({ saduBackgroundCloseHours: 0 }).saduBackgroundCloseHours).toBe(0);
    expect(loaded({ saduBackgroundCloseHours: 5 }).saduBackgroundCloseHours).toBe(12);
    expect(loaded({}).saduIdleOverHdmi).toBe(false);
    expect(loaded({ saduSleep: { at: 5, minutes: 60 } }).saduSleep).toEqual({ at: 5, minutes: 60 });
    expect(loaded({ saduSleep: { at: 5, minutes: 45 } }).saduSleep).toBeNull();
  });
});
