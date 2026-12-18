import { canCloseBackgroundApp, closeBackgroundApp } from "./closeBackgroundApp";
import { requestSaduSystemResult } from "./saduSystem";

export interface SaduHealth {
  /** Memory the TV can still hand out, and its total (MB). */
  availableMb: number;
  /** Apps of the owner's left running in the background, which "free memory" would close. */
  background: string[];
  /** Processor use over one second, all cores (%), or undefined when unreadable. */
  cpu?: number;
  totalMb: number;
  /** The watcher wrote its heartbeat in the last 30 s. */
  watcher: boolean;
}

const SECTION = "--sadu--";
// Memory, the watcher's heartbeat age, the running apps and the processor use over one second, in one root call
// (read-only). The processor figure comes from two readings of /proc/stat: busy time / all time between them.
const HEALTH_COMMAND = [
  "awk '/^MemTotal:|^MemAvailable:/ {print $2}' /proc/meminfo",
  "echo " + SECTION,
  "b=$(stat -c %Y /tmp/sadu-watcher-beat 2>/dev/null || echo 0); echo $(( $(date +%s) - b ))",
  "echo " + SECTION,
  "app_launcher -S",
  "echo " + SECTION,
  "read -r _ a b c d e f g h _ < /proc/stat; sleep 1; read -r _ A B C D E F G H _ < /proc/stat",
  "t=$(( (A+B+C+D+E+F+G+H) - (a+b+c+d+e+f+g+h) )); i=$(( (D+E) - (d+e) ))",
  '[ "$t" -gt 0 ] && echo $(( 100 * (t - i) / t ))',
].join("\n");

export const runningApps = (list: string): string[] =>
  list
    .split("\n")
    .map((line) => /^\s*(\S+)\s+\(\d+\)/.exec(line)?.[1])
    .filter((id): id is string => Boolean(id));

export const parseSaduHealth = (output: string): SaduHealth | undefined => {
  const [memory = "", beat = "", apps = "", load = ""] = output.split(SECTION);
  const cpu = load.trim() === "" ? Number.NaN : Number(load.trim());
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
    cpu: Number.isFinite(cpu) && cpu >= 0 && cpu <= 100 ? cpu : undefined,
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
