import { expect, test } from "vitest";

import { canCloseBackgroundApp, closeBackgroundCommand } from "./closeBackgroundApp";

test("allows installed app identifiers but rejects services, launcher and shell input", () => {
  expect(canCloseBackgroundApp("vYmY3ACVaa.emby")).toBe(true);
  for (const id of [
    "DclHome001.Home",
    "SaduIdle01.Idle",
    "vetrotvapp.Root",
    "abcdefghij.service",
    "org.tizen.tv-viewer",
    "abc; reboot",
    "abcdefghij.x'bad",
  ]) {
    expect(canCloseBackgroundApp(id)).toBe(false);
    expect(() => closeBackgroundCommand(id)).toThrow();
  }
});

test("checks native foreground and visible windows before closing exactly the selected app once", () => {
  const command = closeBackgroundCommand("vYmY3ACVaa.emby");
  const encoded = /printf %s '([^']+)'/.exec(command)?.[1];
  const script = atob(encoded || "");
  expect(script).toContain('if [ "$front_app" != DclHome001.Home ]');
  expect(script).toContain("$4 == pid");
  expect(script.indexOf("$4 == pid")).toBeLessThan(script.indexOf("app_launcher -k"));
  expect(script.match(/app_launcher -k/g)).toHaveLength(1);
  expect(script).toContain("sadu-close:retained");
  expect(script).not.toContain("kill -9");
});
