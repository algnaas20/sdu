import { expect, test } from "vitest";

import { WATCHER_PATHS, watcherUpdateCommand, watcherUpdateScript } from "./saduWatcherUpdate";

const script = watcherUpdateScript();
const line = (text: string) => script.split("\n").findIndex((entry) => entry.includes(text));

test("works only in a root-only folder and never gives a watcher to a TV without one", () => {
  expect(script.startsWith("umask 077\n")).toBe(true);
  expect(script).toContain('[ "$(stat -c %u:%a .)" = 0:700 ] || exit 0');
  expect(script).toContain('[ -f "$B" ] && [ -f "$I" ]');
  expect(script).toContain(WATCHER_PATHS.bundled);
});

test("tries each bundled build once and waits for a launcher update to be confirmed", () => {
  expect(script).toContain(
    '[ "$(cat applied 2>/dev/null)" != "$H" ] && [ "$(cat failed 2>/dev/null)" != "$H" ] || exit 0',
  );
  expect(line("while [ -d " + WATCHER_PATHS.updateLock)).toBeLessThan(line('H=$(sha256sum "$B"'));
  expect(line('"$(cat pending 2>/dev/null)" = "$H"')).toBeLessThan(line("mark pending"));
});

test("keeps the previous watcher, skips the idle screen, and puts it back when the new one stops", () => {
  // By process name: the arguments of a command sent at the same moment name the idle app too.
  expect(line('ps -eo comm | grep -q "^SaduIdle01"')).toBeLessThan(line("stopw ||"));
  expect(script).not.toContain("ps -eo args");
  expect(line('cp -f "$I" prev')).toBeLessThan(line('cp -f new "$I"'));
  const lines = script.split("\n");
  expect(lines[lines.length - 1]).toBe("stopw; restore; mark failed; : > pending; start");
  expect(script).toContain('*"$L"*SaduMotionIdle.dll*) kill -TERM');
});

test("travels base64-encoded and detached, so the cleanup request returns at once", () => {
  const command = watcherUpdateCommand();
  expect(command.startsWith("nohup /bin/sh -c")).toBe(true);
  expect(command.endsWith("&")).toBe(true);
  const encoded = /printf %s '([^']+)'/.exec(command)?.[1] ?? "";
  expect(atob(encoded)).toBe(script);
});
