import { canCloseBackgroundApp, closeBackgroundApp } from "./closeBackgroundApp";
import { requestSaduSystemResult } from "./saduSystem";

export interface SaduHealth {
  /** Memory the TV can still hand out, and its total (MB). */
  availableMb: number;
  /** Apps of the owner's left running in the background, which "free memory" would close. */
  background: string[];
  totalMb: number;
  /** The watcher wrote its heartbeat in the last 30 s. */
  watcher: boolean;
}

const SECTION = "--sadu--";
// Memory, the watcher's heartbeat age and the running apps, in one root call (read-only).
const HEALTH_COMMAND = [
  "awk '/^MemTotal:|^MemAvailable:/ {print $2}' /proc/meminfo",
  "echo " + SECTION,
  "b=$(stat -c %Y /tmp/sadu-watcher-beat 2>/dev/null || echo 0); echo $(( $(date +%s) - b ))",
  "echo " + SECTION,
  "app_launcher -S",
].join("\n");

export const runningApps = (list: string): string[] =>
  list
    .split("\n")
    .map((line) => /^\s*(\S+)\s+\(\d+\)/.exec(line)?.[1])
    .filter((id): id is string => Boolean(id));

export const parseSaduHealth = (output: string): SaduHealth | undefined => {
  const [memory = "", beat = "", apps = ""] = output.split(SECTION);
  const [total, available] = memory.trim().split(/\s+/).map(Number);
  const age = Number(beat.trim());
  if (!total || available === undefined || !Number.isFinite(available)) {
    return undefined;
  }
  return {
    availableMb: Math.round(available / 1024),
    totalMb: Math.round(total / 1024),
    watcher: Number.isFinite(age) && age >= 0 && age < 30,
    background: runningApps(apps).filter(canCloseBackgroundApp),
  };
};

export const readSaduHealth = async (): Promise<SaduHealth | undefined> => {
  try {
    const result = await requestSaduSystemResult("/exec", { cmd: HEALTH_COMMAND });
    return result ? parseSaduHealth(result.output ?? "") : undefined;
  } catch {
    return undefined;
  }
};

/** Closes the owner's apps left in the background (never Home, the idle screen, services or Samsung's system apps,
 * and never an app on screen), one at a time; returns how many closed. */
export const freeSaduMemory = async (apps: readonly string[]): Promise<number> => {
  let closed = 0;
  for (const id of apps) {
    if ((await closeBackgroundApp(id)) === "closed") {
      closed++;
    }
  }
  return closed;
};
