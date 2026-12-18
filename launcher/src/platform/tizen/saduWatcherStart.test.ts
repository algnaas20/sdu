import { expect, test } from "vitest";

import { asciiBase64, watcherStartCommand, watcherStartScript } from "./saduWatcherStart";

test("encodes the start script the same way the browser does", () => {
  for (const text of ["", "a", "ab", "abc", watcherStartScript]) {
    expect(asciiBase64(text)).toBe(btoa(text));
  }
  const encoded = /printf %s '([^']+)'/.exec(watcherStartCommand)?.[1] ?? "";
  expect(atob(encoded)).toBe(watcherStartScript);
});

test("runs nothing on a TV without a root-owned watch script", () => {
  const lines = watcherStartScript.split("\n");
  expect(lines[1]).toBe('[ -f "$F" ] && [ ! -L "$F" ] && [ "$(stat -c %u "$F")" = 0 ] || exit 0');
  expect(lines[lines.length - 1]).toContain('nohup /bin/sh -c "$(cat "$F")"');
});

test("locks root's files against other apps before it starts anything", () => {
  const start = watcherStartScript.indexOf("nohup");
  expect(watcherStartScript.indexOf('chmod +t "$R"')).toBeLessThan(start);
  expect(watcherStartScript.indexOf('chmod go-w "$f"')).toBeLessThan(start);
  expect(watcherStartScript).toContain('chmod 755 "$R/motion"');
});

test("restarts a watcher that hung after it had beaten, and only its own dotnet", () => {
  expect(watcherStartScript).toContain('[ "$T" -ge "$S" ] && [ $((N - T)) -gt 90 ]');
  expect(watcherStartScript).toContain('pgrep -P "$P"');
  // After standby the beat is old for a moment: a watcher is stopped only if it stays silent 6 s more.
  expect(watcherStartScript).toMatch(/sleep 6; if \[ "\$\(stat -c %Y "\$B"\)" = "\$T" \]/);
  expect(watcherStartScript).toContain('*"$L"*SaduMotionIdle.dll*) ;;');
});
