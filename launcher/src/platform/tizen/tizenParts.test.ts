import { expect, test } from "vitest";

import guide from "../../../../SAMSUNG-TUNING.md?raw";
import watch from "../../../../sdu/watcher/sadu-idle-watch.sh?raw";
import runtime from "../../../../sdu/watcher/SaduMotionIdle.runtimeconfig.json?raw";

import { partsIn, readScript, setScript } from "./createTizenParts";
import { WATCH_SCRIPT, WATCHER_RUNTIME, watcherInstallScript } from "./saduWatcherInstall";
import { TIZEN_PARTS } from "./tizenParts";

const names = Object.values(TIZEN_PARTS).reduce<string[]>((all, { apps, units }) => [...all, ...apps, ...(units ?? [])], []);

test("never touches what the TV cannot do without", () => {
  const kept = guide.slice(guide.indexOf("### B1."), guide.indexOf("### B2."));
  const guarded = (kept.match(/`[A-Za-z0-9_.-]+`/g) ?? []).map((name) => name.slice(1, -1));
  expect(guarded).toContain("nagsam-daemon");
  expect(names.filter((name) => guarded.some((one) => name === one || name.replace(/\.\w+$/, "") === one))).toEqual([]);
  expect(names).not.toContain("com.samsung.tv.sboard-app");
  // They go into a command of root's as they are.
  expect(names.filter((name) => !/^[A-Za-z0-9_.-]+$/.test(name))).toEqual([]);
  expect(new Set(names).size).toBe(names.length);
});

test("a part is on while anything of it is, and missing where the TV has none of it", () => {
  expect(
    partsIn("com.samsung.tv.mybixby|true\norg.tizen.voice-app|false\norg.tizen.channel-list|true\nerror: x\n"),
  ).toEqual({ channels: false, voice: true });
  expect(partsIn("adagent-service.service|true\ncom.samsung.tv.adagent-service|true\n")).toEqual({ ads: false });
  expect(partsIn("")).toEqual({});
  expect(readScript()).toContain("'com.samsung.tv.ghdaemon'");
});

test("writes down how an app was before it turns it off, and tells the manager before the database", () => {
  const script = setScript({ voice: false }, "7");
  const at = (text: string) => script.indexOf(text);
  expect(at("mv before.new before || exit 1")).toBeLessThan(at("pkgcmd -D"));
  expect(at("pkgcmd -D")).toBeLessThan(at("app_disable='true' WHERE"));
  expect(script).toContain("org.tizen.voice-app");
  expect(script).not.toContain("com.samsung.tv.airplay-app-2");
  expect(script.endsWith("echo 7 > done")).toBe(true);
});

test("a new TV gets the same watcher files as the guide gives by hand", () => {
  expect(WATCH_SCRIPT).toBe(watch.replace(/\r\n/g, "\n"));
  expect(JSON.parse(WATCHER_RUNTIME)).toEqual(JSON.parse(runtime));
  const lines = watcherInstallScript().split("\\n");
  // Whole before it starts: the script Home looks for comes last.
  expect(lines[lines.length - 1].endsWith('mv -f "$N/script" "$S"')).toBe(true);
});
