import type { PartId, PartsState, TvParts } from "../../shared/lighten/parts";

import { requestSaduSystem, requestSaduSystemResult } from "./saduSystem";
import { watcherInstallScript } from "./saduWatcherInstall";
import { asciiBase64 } from "./saduWatcherStart";
import { TIZEN_PARTS } from "./tizenParts";

const IDS = Object.keys(TIZEN_PARTS) as PartId[];
const POLL_MS = 1500;
/** An app takes the manager up to a second, and "as light as it gets" may be sixty of them. */
const LONGEST_MS = 240_000;

export interface PartsPaths {
  readonly database: string;
  readonly home: string;
  /** Empty files here keep some units from starting (SAMSUNG-TUNING.md, C7). */
  readonly markers: string;
  readonly masks: string;
  readonly units: string;
}
const PATHS: PartsPaths = {
  database: "/opt/dbspace/.pkgmgr_parser.db",
  home: "/opt/usr/share/sadu-home",
  markers: "/opt/usr/share/systemd/system",
  masks: "/run/systemd/system",
  units: "/usr/lib/systemd/system",
};
const namesOf = (ids: readonly PartId[], kind: "apps" | "units") =>
  ids.reduce<string[]>((all, id) => [...all, ...(TIZEN_PARTS[id]?.[kind] ?? [])], []);

/** One line for each that this TV has: its name, and "true" while it is off. */
export const readScript = (paths: PartsPaths = PATHS) =>
  [
    `sqlite3 -readonly ${paths.database} "SELECT app_id||'|'||app_disable FROM package_app_info WHERE app_id IN (${namesOf(
      IDS,
      "apps",
    )
      .map((name) => `'${name}'`)
      .join(",")});" || exit 1`,
    `for u in ${namesOf(IDS, "units").join(" ")}; do [ -f ${paths.units}/$u ] || continue; if [ "$(readlink ${
      paths.masks
    }/$u)" = /dev/null ]; then echo "$u|true"; else echo "$u|false"; fi; done`,
  ].join("\n");

/** On while anything of it is. A unit alone says nothing where its apps are known: some start only when they are asked. */
export const partsIn = (said: string): PartsState => {
  const off = said.split("\n").reduce<Record<string, boolean>>((all, line) => {
    const [name, disabled] = line.trim().split("|");
    return disabled === "true" || disabled === "false" ? { ...all, [name]: disabled === "true" } : all;
  }, {});
  return IDS.reduce<PartsState>((all, id) => {
    const there = [...namesOf([id], "apps"), ...namesOf([id], "units")].filter((name) => name in off);
    return there.length ? { ...all, [id]: there.some((name) => !off[name]) } : all;
  }, {});
};

/**
 * Off and on again, through Samsung's own manager first (it keeps what it runs in its memory) and in its database. How each
 * app was is written down before the first change, and goes back exactly so. Units are only masked in /run: they are back by
 * themselves after a start without SDU.
 */
export const setScript = (change: PartsState, token: string, paths: PartsPaths = PATHS) => {
  const off = IDS.filter((id) => change[id] === false);
  const on = IDS.filter((id) => change[id] === true);
  const list = (names: readonly string[]) => names.join(" ");
  return [
    "umask 077",
    `H=${paths.home}; W=$H/lighten; D=${paths.database}; M=${paths.masks}; U=${paths.units}; K=${paths.markers}`,
    // Every app may write in sadu-home: only a folder that root made and nobody else can touch.
    '[ ! -L "$W" ] || exit 1',
    '[ -d "$W" ] || mkdir "$W" || exit 1',
    'cd "$W" && [ "$(stat -c %u:%a .)" = "$(id -u):700" ] || exit 1',
    "find . -maxdepth 1 -name lock -type d -mmin +3 -exec rmdir {} + 2>/dev/null",
    "mkdir lock 2>/dev/null || exit 1",
    "trap 'rmdir lock' EXIT",
    'q() { sqlite3 -cmd ".timeout 5000" "$@"; }',
    "row() { q -readonly \"$1\" \"SELECT app_onboot||'|'||app_autorestart FROM package_app_info WHERE app_id='$2' AND app_disable='$3';\" 2>/dev/null; }",
    "touch before || exit 1",
    // How an app was before anybody turned it off: "onboot|autorestart", from the copies made when a TV was tuned by hand, the whole
    // database or a list of rows (SAMSUNG-TUNING.md, B2).
    "was() {",
    '  for b in "$H"/backups/*/pkgmgr_parser.db; do [ -f "$b" ] || continue; o=$(row "$b" "$1" false); [ -z "$o" ] || { echo "$o"; return; }; done',
    '  for b in "$H"/backups/*.json "$H"/backups/*/*.json; do [ -f "$b" ] || continue; o=$(tr -d "\\n " < "$b" | tr "}" "\\n" | grep -F "\\"app_id\\":\\"$1\\"" | grep -F "\\"app_disable\\":\\"false\\"" | sed -n "s/.*\\"app_onboot\\":\\"\\([a-z]*\\)\\".*\\"app_autorestart\\":\\"\\([a-z]*\\)\\".*/\\1|\\2/p" | head -1); [ -z "$o" ] || { echo "$o"; return; }; done',
    "}",
    `for id in ${list(namesOf(off, "apps"))}; do`,
    '  r=$(row "$D" "$id" false)',
    // Off already, and nobody knows it otherwise: Samsung or he had it so, and it stays so when the rest comes back.
    '  if [ -z "$r" ]; then [ -n "$(row "$D" "$id" true)" ] || continue; grep -q "^$id|" before || { r=$(was "$id"); echo "$id|${r:-off}" >> before || exit 1; }; continue; fi',
    '  grep -v "^$id|" before > before.new; echo "$id|$r" >> before.new && mv before.new before || exit 1',
    '  pkgcmd -D -t app -n "$id" --global >/dev/null 2>&1',
    '  q "$D" "UPDATE package_app_info SET app_onboot=\'false\',app_autorestart=\'false\',app_disable=\'true\' WHERE app_id=\'$id\';"',
    '  app_launcher -k "$id" >/dev/null 2>&1',
    "done",
    "n=",
    `for u in ${list(namesOf(off, "units"))}; do [ -f "$U/$u" ] || continue; [ -e "$M/$u" ] || [ -L "$M/$u" ] || ln -s /dev/null "$M/$u"; n="$n $u"; done`,
    '[ -z "$n" ] || { systemctl daemon-reload; systemctl stop --no-block $n; } >/dev/null 2>&1',
    `for id in ${list(namesOf(on, "apps"))}; do`,
    '  [ -n "$(row "$D" "$id" true)" ] || continue',
    '  r=$(sed -n "s/^$id|//p" before | tail -1); [ "$r" != off ] || continue; [ -n "$r" ] || r=$(was "$id")',
    '  case "$r" in "true|true"|"true|false"|"false|true"|"false|false") ;; *) r="false|false";; esac',
    '  q "$D" "UPDATE package_app_info SET app_onboot=\'${r%|*}\',app_autorestart=\'${r#*|}\',app_disable=\'false\' WHERE app_id=\'$id\';"',
    '  pkgcmd -A -t app -n "$id" --global >/dev/null 2>&1',
    "done",
    "n=",
    `for u in ${list(namesOf(on, "units"))}; do rm -f "$K/\${u%.*}"; [ -f "$U/$u" ] || continue; [ "$(readlink "$M/$u")" != /dev/null ] || rm -f "$M/$u"; n="$n $u"; done`,
    '[ -z "$n" ] || { systemctl daemon-reload; systemctl start --no-block $n; } >/dev/null 2>&1',
    `echo ${token} > done`,
  ].join("\n");
};

const detached = (script: string) =>
  "nohup /bin/sh -c \"$(printf %s '" + asciiBase64(script) + "' | base64 -d)\" </dev/null >/dev/null 2>&1 &";

/** Undefined where SDU has no root shell: then nothing of this can be changed, and nothing is said about it. */
export const createTizenParts = (): TvParts => {
  const run = (cmd: string) => requestSaduSystemResult("/exec", { cmd }).then((said) => said?.output);
  const read = () =>
    run(readScript()).then(
      (said) => (said === undefined ? undefined : partsIn(said)),
      () => undefined,
    );
  const wait = () => new Promise((resolve) => window.setTimeout(resolve, POLL_MS));
  return {
    startsUndo: true,
    // Samsung's Home stands behind SDU already; what is left is the small program that hears the remote over other apps.
    prepare: () =>
      requestSaduSystem("/exec", { cmd: watcherInstallScript() }).then(
        () => true,
        () => false,
      ),
    read,
    async set(change) {
      const token = String(Date.now());
      await requestSaduSystem("/exec", { cmd: detached(setScript(change, token)) });
      for (const until = Date.now() + LONGEST_MS; Date.now() < until;) {
        await wait();
        const said = await run(`cat ${PATHS.home}/lighten/done 2>/dev/null; true`).catch(() => "");
        if (said?.trim() === token) {
          const now = await read();
          return (
            now !== undefined &&
            IDS.every((id) => change[id] === undefined || now[id] === undefined || now[id] === change[id])
          );
        }
      }
      return false;
    },
  };
};
