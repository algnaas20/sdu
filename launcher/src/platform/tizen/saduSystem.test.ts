import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { watcherStartCommand } from "./saduWatcherStart";
import { watcherUpdateCommand } from "./saduWatcherUpdate";

let requests: RequestStub[] = [];
class RequestStub {
  status = 200;
  responseText = '{"ok":true}';
  onload = () => undefined;
  onerror = () => undefined;
  ontimeout = () => undefined;
  timeout = 0;
  body = "";
  open() {}
  setRequestHeader() {}
  send(body: string) {
    this.body = body;
    requests.push(this);
  }
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
  requests = [];
  vi.stubGlobal("XMLHttpRequest", RequestStub);
  vi.stubGlobal("webapis", { network: { getIp: () => "192.0.2.10" } });
  vi.spyOn(document, "hidden", "get").mockReturnValue(false);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("waits for in-flight cleanup before Samsung Home and stops maintenance while paused", async () => {
  const system = await import("./saduSystem");
  const dispose = system.startSamsungHomeCleanup();
  await vi.advanceTimersByTimeAsync(2000);
  expect(requests).toHaveLength(1);
  let ready = false;
  const handoff = system.pauseSamsungHomeCleanup().then(() => {
    ready = true;
  });
  await Promise.resolve();
  expect(ready).toBe(false);
  requests[0]?.onload();
  await handoff;
  expect(ready).toBe(true);
  await vi.advanceTimersByTimeAsync(120000);
  expect(requests.filter((request) => request.body.includes("app_launcher -k"))).toHaveLength(1);
  dispose();
});

test("checks the top native application and limits maintenance to Home helpers", async () => {
  const system = await import("./saduSystem");
  const dispose = system.startSamsungHomeCleanup();
  await vi.advanceTimersByTimeAsync(500);
  const command = (JSON.parse(requests[0]?.body ?? "{}") as { cmd: string }).cmd;
  expect(command).toContain("front_pid=");
  expect(command).toContain('"$front_app" != DclHome001.Home');
  // What the remote's Settings key opens is closed only when memory is short: opening it from nothing takes seconds.
  expect(command).toContain('-ge 350 ] || short="com.samsung.tv.quicklaunch com.samsung.tv.home.sidebar"');
  expect(/allowed="([^"]*)"/.exec(command)?.[1]).not.toMatch(/quicklaunch|sidebar/);
  expect(/allowed="([^"]*)"/.exec(command)?.[1]).toMatch(/ \$short$/);
  for (const important of [
    "com.samsung.tv.quicksetting",
    "org.tizen.menu",
    "com.samsung.tv.coba.setting",
    "screen-analysis",
    "settings-service",
    "org.tizen.hbbtv",
    "com.samsung.tv.preview-updater",
  ]) {
    expect(command).not.toContain(important);
  }
  expect(command).toContain('"$(ps -eo args)"');
  dispose();
});

test("sends the watcher update with the first cleanup only, not with each maintenance pass", async () => {
  const system = await import("./saduSystem");
  const dispose = system.startSamsungHomeCleanup();
  await vi.advanceTimersByTimeAsync(500);
  expect(requests[0]?.body).toContain("printf %s");
  const first = (JSON.parse(requests[0]?.body ?? "{}") as { cmd: string }).cmd;
  expect(first.indexOf('nohup /bin/sh -c "$(printf')).toBe(0);
  requests[0]?.onload();
  await vi.advanceTimersByTimeAsync(30000);
  const later = requests.slice(1).map((request) => (JSON.parse(request.body) as { cmd: string }).cmd);
  const maintenance = later.find((cmd) => cmd.includes("front_pid="));
  expect(maintenance).toBeDefined();
  expect(maintenance).not.toContain(watcherUpdateCommand());
  expect(maintenance?.startsWith(watcherStartCommand)).toBe(true);
  dispose();
});

test("rechecks respawning Home helpers but sends nothing while hidden", async () => {
  const system = await import("./saduSystem");
  const dispose = system.startSamsungHomeCleanup();
  await vi.advanceTimersByTimeAsync(500);
  requests[0]?.onload();
  await vi.advanceTimersByTimeAsync(0);
  requests[1]?.onload();
  await vi.advanceTimersByTimeAsync(30000);
  expect(requests.filter((request) => request.body.includes("front_pid="))).toHaveLength(2);
  requests[2]?.onload();
  await vi.advanceTimersByTimeAsync(0);
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  document.dispatchEvent(new Event("visibilitychange"));
  const before = requests.length;
  await vi.advanceTimersByTimeAsync(90000);
  expect(requests).toHaveLength(before);
  dispose();
});

test("focus after returning Home restarts cleanup without parallel requests", async () => {
  const system = await import("./saduSystem");
  const dispose = system.startSamsungHomeCleanup();
  await vi.advanceTimersByTimeAsync(500);
  window.dispatchEvent(new Event("focus"));
  await vi.advanceTimersByTimeAsync(500);
  expect(requests).toHaveLength(1);
  requests[0]?.onload();
  await vi.advanceTimersByTimeAsync(0);
  requests[1]?.onload();
  dispose();
});

test("serializes custom idle and native protection restoration", async () => {
  const system = await import("./saduSystem");
  system.setSaduSystemScreensaver(false);
  system.setSaduSystemScreensaver(true);
  await vi.advanceTimersByTimeAsync(0);
  expect(requests).toHaveLength(1);
  expect((JSON.parse(requests[0]?.body ?? "{}") as { cmd: string }).cmd).toContain("native_value=0");
  for (let index = 0; index < 4; index += 1) {
    requests[index]?.onload();
    await vi.advanceTimersByTimeAsync(0);
  }
  const states = requests
    .map((request) => JSON.parse(request.body) as { cmd: string })
    .filter((request) => request.cmd.includes("native_value="))
    .map((request) => request.cmd.includes("native_value=1"));
  expect(states).toEqual([false, true]);
});

test.each([
  { ok: true, exit_code: 1 },
  { ok: true, timed_out: true },
])("rejects unsuccessful native execution despite HTTP success: %j", async (reply) => {
  const system = await import("./saduSystem");
  const operation = system.requestSaduSystemResult("/exec", { cmd: "test" });
  const assertion = expect(operation).rejects.toThrow("Root shell operation failed");
  requests[0].responseText = JSON.stringify(reply);
  requests[0].onload();
  await assertion;
});

test("app-profile setting controls the native enable marker", async () => {
  const system = await import("./saduSystem");
  const enable = system.configureSaduAppProfiles(true);
  expect(JSON.parse(requests[0].body)).toEqual({ cmd: "touch /opt/usr/share/sadu-home/app-profiles-enabled" });
  requests[0].onload();
  await enable;
  const disable = system.configureSaduAppProfiles(false);
  expect(JSON.parse(requests[1].body)).toEqual({ cmd: "rm -f /opt/usr/share/sadu-home/app-profiles-enabled" });
  requests[1].onload();
  await disable;
});
