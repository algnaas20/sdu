import { keyboardRepairCommand } from "./saduKeyboard";
import { watcherStartCommand } from "./saduWatcherStart";
import { watcherUpdateCommand } from "./saduWatcherUpdate";

const STOCK_HOME_APPS = [
  "com.samsung.tv.csfs",
  "com.samsung.tv.homeupdateview",
  "com.samsung.tv.home.media",
  "com.samsung.tv.home.art",
  "com.samsung.tv.home.game",
  "com.samsung.tv.gamehome",
  "com.samsung.tv.coba.plateauhome",
  "com.samsung.tv.coba.newhome",
  "com.samsung.tv.coba.home-notification",
] as const;
/**
 * What the remote's Settings key opens on Samsung's side. Closed, each press starts them from nothing (several seconds
 * of loading), so they stay in memory and go only when the TV is short of it, or when SDU's own menu has the key: then
 * they are 57 MB for nothing.
 */
const SETTINGS_KEY_APPS = ["com.samsung.tv.quicklaunch", "com.samsung.tv.home.sidebar"] as const;
const SHORT_OF_MEMORY_MB = 350;
const REQUEST_TIMEOUT_MS = 8000;
const CLEANUP_DELAY_MS = 500;
const MAINTENANCE_INTERVAL_MS = 30000;
const RETRY_DELAY_MS = 20000;
const MAX_ATTEMPTS = 6;
const SLOW_RETRY_DELAY_MS = 120000;
let cleanupTask: Promise<void> = Promise.resolve();
let paused = false;
let timer = 0;
let saverEnabled = false;
let idleEnabled = true;
let idleSeconds = 60;
let saverTask: Promise<void> = Promise.resolve();

export interface SaduSystemReply {
  error?: string;
  exit_code?: number;
  ok?: boolean;
  output?: string;
  timed_out?: boolean;
}

// The root shell answers on the TV's own loopback address, so it works with the router off or no network at all.
// The network address (webapis.network.getIp(), a synchronous native call of ~80 ms) is only the fallback for a
// shell that does not listen there: after a failure the next request tries the other address.
const LOOPBACK = "127.0.0.1";
let knownIp: string | undefined = LOOPBACK;

// The shell server of older Vetro versions doubles every backslash and loses quotes, so `printf '%s\n'` wrote the two
// letters \n and names with an apostrophe could end a command early. Every command therefore travels as base64 and is
// unpacked by the TV's own shell.
const PACKED = "/bin/sh -c \"$(printf %s '";
const PACKED_END = "' | base64 -d)\"";
const utf8Base64 = (text: string) =>
  btoa(encodeURIComponent(text).replace(/%([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))));
export const packCommand = (command: string) =>
  command.startsWith(PACKED) && command.endsWith(PACKED_END) ? command : PACKED + utf8Base64(command) + PACKED_END;
const packBody = (path: string, body: unknown) => {
  const command = path === "/exec" && (body as { cmd?: unknown } | null)?.cmd;
  return typeof command === "string" ? { ...(body as object), cmd: packCommand(command) } : body;
};

export const requestSaduSystemResult = (path: string, body: unknown): Promise<SaduSystemReply | undefined> => {
  const network = (window as Window & { webapis?: { network?: { getIp(): string } } }).webapis?.network;
  if (!network) {
    return Promise.resolve(undefined);
  }
  return new Promise((resolve, reject) => {
    try {
      const ip = knownIp ?? network.getIp();
      if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
        knownIp = LOOPBACK;
        reject(new Error("TV network unavailable"));
        return;
      }
      knownIp = ip;
      const request = new XMLHttpRequest();
      request.open("POST", "http://" + ip + ":9000" + path);
      request.timeout = REQUEST_TIMEOUT_MS;
      request.setRequestHeader("Content-Type", "application/json");
      request.onload = () => {
        try {
          const result = JSON.parse(request.responseText) as SaduSystemReply;
          if (
            request.status !== 200 ||
            result.ok === false ||
            result.error ||
            result.timed_out ||
            (typeof result.exit_code === "number" && result.exit_code !== 0)
          ) {
            reject(new Error("Root shell operation failed"));
            return;
          }
          resolve(result);
        } catch {
          reject(new Error("Invalid root shell response"));
        }
      };
      request.onerror = request.ontimeout = () => {
        knownIp = ip === LOOPBACK ? undefined : LOOPBACK;
        reject(new Error("Root shell unavailable"));
      };
      request.send(JSON.stringify(packBody(path, body)));
    } catch {
      reject(new Error("Root shell request failed"));
    }
  });
};

export const requestSaduSystem = (path: string, body: unknown): Promise<void> =>
  requestSaduSystemResult(path, body).then(() => undefined);

const RESEND_MS = [15 * 1000, 45 * 1000, 2 * 60 * 1000, 5 * 60 * 1000];
/**
 * Sends one of the owner's choices until the TV has taken it: the root shell is away for up to a minute after a start
 * or an update, and a choice made then used to be lost. Returns the way to stop, for a newer choice.
 */
export const untilTaken = (name: string, send: () => Promise<void>, taken?: () => void) => {
  let timer = 0;
  let tries = 0;
  let over = false;
  const attempt = () => {
    send().then(
      () => {
        if (!over) {
          taken?.();
        }
      },
      (error: unknown) => {
        console.warn(name + " unavailable", error);
        if (!over) {
          timer = window.setTimeout(attempt, RESEND_MS[Math.min(tries, RESEND_MS.length - 1)]);
          tries += 1;
        }
      },
    );
  };
  attempt();
  return () => {
    over = true;
    window.clearTimeout(timer);
  };
};

const nativeProtectionCommand = (value: number): string =>
  "native_value=" +
  value +
  "\n" +
  'if [ -f /tmp/sadu-motion-ready ] && [ -f /tmp/sadu-global-idle.lock/pid ] && kill -0 "$(cat /tmp/sadu-global-idle.lock/pid)" 2>/dev/null; then native_value=0; fi\n' +
  'vconftool set -t int db/menu/system/auto_protection_time "$native_value" -f';

export const configureSaduIdle = (enabled: boolean, minutes: number): void => {
  idleEnabled = enabled;
  idleSeconds = ([1, 2, 5, 10].includes(minutes) ? minutes : 1) * 60;
  const value = enabled && saverEnabled ? 1 : 0;
  const command =
    "mkdir -p /opt/usr/share/sadu-home\n" +
    "printf 'enabled=" +
    Number(enabled) +
    "\nseconds=" +
    idleSeconds +
    "\n' > /opt/usr/share/sadu-home/idle-config.tmp\n" +
    "mv /opt/usr/share/sadu-home/idle-config.tmp /opt/usr/share/sadu-home/idle-config\n" +
    // This Home answers the watcher's idle requests (saduIdleHost.ts).
    "touch /opt/usr/share/sadu-home/idle-in-home\n" +
    nativeProtectionCommand(value) +
    "\n" +
    "enlightenment_info -scrsaver timeout " +
    idleSeconds;
  saverTask = saverTask
    .then(() => requestSaduSystem("/exec", { cmd: command }))
    .catch((error: unknown) => console.warn("Sadu idle configuration", error));
};

export const setSaduSystemScreensaver = (enabled: boolean): void => {
  saverEnabled = enabled;
  const value = enabled && idleEnabled ? 1 : 0;
  saverTask = saverTask
    .then(() => requestSaduSystem("/exec", { cmd: nativeProtectionCommand(value) }))
    .then(() => requestSaduSystem("/exec", { cmd: "enlightenment_info -scrsaver timeout " + idleSeconds }))
    .catch((error: unknown) => console.warn("Sadu system screensaver", error));
};

export const pauseSamsungHomeCleanup = (): Promise<void> => {
  paused = true;
  window.clearTimeout(timer);
  return cleanupTask;
};

export const startSamsungHomeCleanup = (): (() => void) => {
  let attempts = 0;
  let disposed = false;
  let running = false;
  let syncedIdle = false;
  const schedule = (delay: number) => {
    window.clearTimeout(timer);
    if (!disposed && !paused && !document.hidden) {
      timer = window.setTimeout(run, delay);
    }
  };
  const run = () => {
    if (disposed || paused || document.hidden) {
      return;
    }
    if (running) {
      schedule(CLEANUP_DELAY_MS);
      return;
    }
    running = true;
    const startWatcher = watcherStartCommand;
    const command =
      // Once per Home start or return: bring an installed watcher up to the copy this launcher carries.
      (syncedIdle ? "" : watcherUpdateCommand() + "\n" + keyboardRepairCommand() + "\n") +
      startWatcher +
      "\n" +
      // A native settings overlay can cover Home without hiding its web document.
      // Read the top visible application before stopping any allowlisted Home helpers.
      "running_apps=$(app_launcher -S)\n" +
      "front_pid=$(enlightenment_info -topvwins 2>/dev/null | awk '$1 ~ /^[0-9]+$/ && $4 ~ /^[0-9]+$/ && $4 > 0 && /(^|[[:space:]])(CL|DV)([[:space:]]|$)/ && !/volume-app|VirtualRemoteControl/ {print $4; exit}')\n" +
      'front_app=$(printf \'%s\\n\' "$running_apps" | awk -v pid="$front_pid" \'$2 == "(" pid ")" {print $1; exit}\')\n' +
      'if [ "$front_app" != DclHome001.Home ] && [ "$front_app" != SaduIdle01.Idle ]; then printf \'preserved:%s\\n\' "$front_app"; exit 0; fi\n' +
      "free_mb=$(awk '/^MemAvailable:/ {print int($2 / 1024)}' /proc/meminfo); short=\n" +
      `[ "\${free_mb:-9999}" -ge ${SHORT_OF_MEMORY_MB} ] || short="${SETTINGS_KEY_APPS.join(" ")}"\n` +
      `ps -eo args | grep -q '[S]aduMotionIdle.dll menu' && short="${SETTINGS_KEY_APPS.join(" ")}"\n` +
      'printf \'%s\\n\' "$running_apps" "$(ps -eo args)" | awk -v allowed="' +
      STOCK_HOME_APPS.join(" ") +
      ' $short" \'BEGIN {n=split(allowed,a," "); for(i=1;i<=n;i++) keep[a[i]]=1} {if($1 in keep) found[$1]=1; for(id in keep) for(j=1;j<=3 && j<=NF;j++) if(index($j,"/" id "/")) found[id]=1} END {for(id in found) print id}\' | while IFS= read -r id; do app_launcher -k "$id" >/dev/null 2>&1 || true; done';
    cleanupTask = requestSaduSystem("/exec", { cmd: command })
      .then(() => {
        running = false;
        attempts = 0;
        if (!syncedIdle) {
          syncedIdle = true;
          configureSaduIdle(idleEnabled, idleSeconds / 60);
        }
        schedule(MAINTENANCE_INTERVAL_MS);
      })
      .catch(() => {
        running = false;
        attempts += 1;
        // A TV whose root shell is slow to come back (after a power cut) is tried every few minutes, never given up.
        schedule(attempts < MAX_ATTEMPTS ? RETRY_DELAY_MS : SLOW_RETRY_DELAY_MS);
      });
  };
  const resume = () => {
    window.clearTimeout(timer);
    if (!document.hidden) {
      paused = false;
      attempts = 0;
      syncedIdle = false;
      timer = window.setTimeout(run, CLEANUP_DELAY_MS);
    }
  };
  document.addEventListener("visibilitychange", resume);
  window.addEventListener("focus", resume);
  window.addEventListener("pageshow", resume);
  resume();
  return () => {
    disposed = true;
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", resume);
    window.removeEventListener("focus", resume);
    window.removeEventListener("pageshow", resume);
  };
};

export const configureSaduAppProfiles = (enabled: boolean): Promise<void> =>
  requestSaduSystem("/exec", {
    cmd: enabled
      ? "touch /opt/usr/share/sadu-home/app-profiles-enabled"
      : "rm -f /opt/usr/share/sadu-home/app-profiles-enabled",
  });

const SADU_ROOT = "/opt/usr/share/sadu-home";
const replaceFile = (name: string, value: string) =>
  "printf '%s\\n' " +
  value +
  " > " +
  SADU_ROOT +
  "/" +
  name +
  ".tmp && mv " +
  SADU_ROOT +
  "/" +
  name +
  ".tmp " +
  SADU_ROOT +
  "/" +
  name;

const flagFile = (name: string, on: boolean) => (on ? replaceFile(name, "1") : "rm -f " + SADU_ROOT + "/" + name);

export interface SaduWatcherOptions {
  /** Hours without the remote after which the TV is turned off, with a notice first; 0 = never. */
  readonly awayHours: number;
  /** How many hours an app may stay in the background; 0 = never closed. */
  readonly closeHours: number;
  /** How much of the picture the glass lets through, in percent; SDU's menu over the apps follows it. */
  readonly glassClarity: number;
  /** Sadu idle over HDMI sources. */
  readonly idleOverHdmi: boolean;
  /** The remote's Prime Video and Disney+ keys open Emby and YouTube. */
  readonly remoteRemap: boolean;
  /** The remote's Settings key opens SDU's own menu. */
  readonly settingsMenu: boolean;
  /** The volume in SDU's look instead of Samsung's bar. */
  readonly volumeBar: boolean;
}

/** The watcher and its menu read these files themselves (every 5 s and every minute). */
export const configureSaduWatcherOptions = ({
  awayHours,
  closeHours,
  glassClarity,
  idleOverHdmi,
  remoteRemap,
  settingsMenu,
  volumeBar,
}: SaduWatcherOptions): Promise<void> =>
  requestSaduSystem("/exec", {
    cmd:
      replaceFile("background-close-hours", String(Math.max(0, Math.min(999, Math.round(closeHours))))) +
      "\n" +
      replaceFile("away-hours", String(awayHours)) +
      "\n" +
      flagFile("idle-hdmi", idleOverHdmi) +
      "\n" +
      flagFile("remote-remap", remoteRemap) +
      "\n" +
      replaceFile("settings-menu", settingsMenu ? "1" : "0") +
      "\n" +
      replaceFile("volume-bar", volumeBar ? "1" : "0") +
      "\n" +
      replaceFile("glass-clarity", String(Math.round(glassClarity))),
  });

/** Leaves a text for the watcher, whatever is in it: base64, for the shell on the way takes nothing else as it is. */
export const saveSaduText = (name: string, text: string): Promise<void> =>
  requestSaduSystem("/exec", { cmd: replaceFile(name, "'" + utf8Base64(text) + "'") });

/** Sleep timer: the watcher turns the TV off at this time (epoch ms) with the remote's power key. A time already
 * past, or null, cancels it; the watcher also drops a time it missed by more than 2 minutes (the TV was off). */
export const setSaduSleepTimer = (at: number | null): Promise<void> =>
  requestSaduSystem("/exec", {
    cmd:
      at !== null && at > Date.now()
        ? replaceFile("sleep-at", String(Math.floor(at / 1000)))
        : "rm -f " + SADU_ROOT + "/sleep-at",
  });
