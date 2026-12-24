import type { SduUpdateInstaller, SduUpdateStatus } from "../../contracts/updates";
import { SDU_REPOSITORY } from "../../shared/sduVersion";

import { requestSaduSystemResult } from "./saduSystem";

// Self-update on a rooted TV, through the root shell the launcher already uses (saduSystem.ts).
// A GitHub Release vX.Y.Z carries an unsigned sdu-X.Y.Z.wgt (sdu/tv-tools/build_release_asset.py). The TV
// downloads it in the background and checks its sha256. On OK (or by itself in automatic mode) it unpacks it,
// checks every file against the manifest inside, and swaps the new files in for the installed app's files.
// Tizen checks a package's signature only when pkgcmd installs it, not when the app starts, so no certificate is
// needed. The new Home confirms it started (confirmCommand); without that within 90 s the old files come back.
// Each job runs detached: the exec endpoint stops answering after 20 s and the install restarts Home.
const DIR = "/opt/usr/share/sadu-home/update";
const APP = "/opt/usr/apps/DclHome001";
const VERSION = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/;
const SHA256 = /^[0-9a-f]{64}$/;
const MAX_BYTES = 60 * 1024 * 1024;
const MAX_UNPACKED_BYTES = 200 * 1024 * 1024;
// The root shell this job is driven through belongs to the program that rooted the TV, but Tizen runs its service in one
// process with SDU's own Watcher, which the install restarts: the shell is away for up to a minute, and only then can
// the new Home confirm.
const CONFIRM_SECONDS = 90;
const STATES = ["downloading", "ready", "installing", "installed", "failed"] as const;
// The same rule build_release_asset.py applies to every name.
const NAME = "^[A-Za-z0-9_][A-Za-z0-9._/-]*$";

export const assetName = (version: string) => "sdu-" + version + ".wgt";

export const assetUrl = (version: string) =>
  "https://github.com/" + SDU_REPOSITORY + "/releases/download/v" + version + "/" + assetName(version);

const checkVersion = (version: string) => {
  if (!VERSION.test(version)) {
    throw new Error("Invalid SDU version");
  }
};

// The working folder check, shared by the jobs and the start confirmation.
const enterDir = [
  // The exec server runs with umask 000: without this the downloaded package would be writable by any app
  // between its sha256 check and the install.
  "umask 077",
  // sadu-home is writable by every app, so the update folder could be swapped for another one. The job works
  // inside the folder it checked (a rename after the check does not move the shell out of it): it must be a
  // real directory (not a link: cd and stat would follow it) owned by root with mode 755, else nothing runs.
  "[ ! -L " + DIR + " ] || exit 0",
  "cd " + DIR + ' 2>/dev/null && [ "$(stat -c %u:%a .)" = 0:755 ] || exit 0',
  "D=.",
];

// Shared head of both jobs: a checked working folder, status writer and a lock.
const head = (version: string) =>
  [
    ...enterDir,
    "V=" + version,
    // pid and boot id let the status reader tell a running job from one that a power cut or reboot ended.
    "B=$(cat /proc/sys/kernel/random/boot_id 2>/dev/null)",
    'st() { printf \'state=%s\\nversion=%s\\nstage=%s\\npid=%s\\nboot=%s\\n\' "$1" "$V" "$2" "$$" "$B" > "$D/status.tmp" && mv "$D/status.tmp" "$D/status"; }',
    // Longer than the slowest job (two curls of 300 s with two retries each).
    'find "$D" -maxdepth 1 -name lock -type d -mmin +40 -exec rmdir {} + 2>/dev/null',
    // Another job is running; it writes its own status, which the launcher follows.
    'mkdir "$D/lock" 2>/dev/null || exit 0',
    "trap 'rmdir \"$D/lock\"' EXIT",
  ].join("\n");

export const fetchScript = (version: string, sha256: string) => {
  checkVersion(version);
  if (sha256 !== "" && !SHA256.test(sha256)) {
    throw new Error("Invalid SDU package digest");
  }
  const url = assetUrl(version);
  const curl = "nice -n 19 curl --proto =https --proto-redir =https -fsSL --retry 2 --max-time 300";
  return [
    head(version),
    "st downloading fetch",
    // Older downloads are dropped first; only this version's package stays.
    'for f in "$D"/sdu-*.wgt "$D"/sdu-*.part; do [ "$f" = "$D/sdu-$V.wgt" ] || rm -f "$f"; done',
    "S=" + sha256,
    // Without a digest from the API, the release carries sdu-X.Y.Z.wgt.sha256 next to the package.
    '[ -n "$S" ] || S=$(' + curl + " --max-filesize 4096 '" + url + ".sha256' | grep -o -m1 '[0-9a-f]\\{64\\}')",
    '[ -n "$S" ] || { st failed digest; exit 0; }',
    curl +
      " --max-filesize " +
      MAX_BYTES +
      ' -o "$D/sdu-$V.part" \'' +
      url +
      '\' || { rm -f "$D/sdu-$V.part"; st failed download; exit 0; }',
    '[ "$(sha256sum "$D/sdu-$V.part" | cut -d" " -f1)" = "$S" ] || { rm -f "$D/sdu-$V.part"; st failed verify; exit 0; }',
    'mv "$D/sdu-$V.part" "$D/sdu-$V.wgt"',
    "st ready ''",
  ].join("\n");
};

// The install itself, after head(): uses only $D, $V and st, so a test can run it in a scratch folder with
// APP pointing elsewhere. The live files are never written one by one: the new tree is built and checked next
// to them, then two renames swap it in, and the previous tree stays as .sdu-prev for the rollback.
export const installBody = (app = APP) =>
  [
    "R=" + app + "/res; W=$R/wgt; N=$R/.sdu-new; P=$R/.sdu-prev; M=sdu-files.sha256",
    "restart() { app_launcher -k DclHome001.Watcher >/dev/null 2>&1; app_launcher -k DclHome001.Home >/dev/null 2>&1; app_launcher -s DclHome001.Watcher >/dev/null 2>&1; app_launcher -s DclHome001.Home >/dev/null 2>&1; }",
    'fail() { rm -rf "$N"; st failed "$1"; exit 0; }',
    '[ -f "$D/sdu-$V.wgt" ] || { st failed missing; exit 0; }',
    '[ -f "$W/index.html" ] || { st failed missing; exit 0; }',
    "st installing check",
    // Names first: no absolute path, no "..", nothing outside the build's own characters, and the manifest.
    'L=$(unzip -Z1 "$D/sdu-$V.wgt" 2>/dev/null) || fail unpack',
    'printf \'%s\\n\' "$L" | grep -q -x "$M" || fail check',
    "printf '%s\\n' \"$L\" | grep -v -q -E '" + NAME + "' && fail check",
    "printf '%s\\n' \"$L\" | grep -q -E '(^|/)[.][.](/|$)' && fail check",
    // Room for the new tree next to the old one and the kept previous copy. UnZip 6.0 prints "N files, B bytes
    // uncompressed", the TV's UnZip 6.1 prints "Members: N; Bytes uncompressed: B".
    'T=$(unzip -Zt "$D/sdu-$V.wgt" 2>/dev/null | sed -n -e "s/^[0-9]* files*, \\([0-9]*\\) bytes uncompressed.*/\\1/p" -e "s/.*Bytes uncompressed: \\([0-9]*\\).*/\\1/p" | head -n 1)',
    '[ -n "$T" ] && [ "$T" -le ' + MAX_UNPACKED_BYTES + " ] || fail space",
    "F=$(df -k \"$R\" | awk 'NR==2 {print $4}')",
    '[ -n "$F" ] && [ $((F * 1024)) -ge $((T * 2 + 52428800)) ] || fail space',
    "st installing unpack",
    'rm -rf "$N" && mkdir "$N" && nice -n 19 unzip -q -o "$D/sdu-$V.wgt" -d "$N" >/dev/null 2>&1 || fail unpack',
    // Plain files and folders only, each file as the manifest says, and the manifest names exactly the files
    // in the package (no file left out, none twice, no line sha256sum would skip).
    '[ -z "$(find "$N" ! -type f ! -type d)" ] || fail check',
    '(cd "$N" && sha256sum -c --status "$M") >/dev/null 2>&1 || fail check',
    '[ "$(cd "$N" && find . -type f ! -path "./$M" | sed "s#^[.]/##" | sort)" = "$(sed "s/^[0-9a-f]\\{64\\}  //" "$N/$M" | sort)" ] || fail check',
    'rm -f "$N/$M"',
    // In place, the app's registration stays as pkgcmd made it: a release that changes config.xml (privileges,
    // services) needs an install from the PC.
    '[ "$(sha256sum < "$N/config.xml")" = "$(sha256sum < "$W/config.xml")" ] || fail pc',
    'for f in "$W"/author-signature.xml "$W"/signature*.xml; do [ -f "$f" ] && cp -p "$f" "$N/"; done',
    // Owner, modes and SMACK label as the installed files have them.
    'O=$(stat -c %u:%g "$W/index.html")',
    'S=$(chsmack "$W/index.html" 2>/dev/null | sed -n \'s/.*access="\\([^"]*\\)".*/\\1/p\')',
    'chown -R "$O" "$N" && find "$N" -type d -exec chmod 755 {} + && find "$N" -type f -exec chmod 644 {} + || fail label',
    'if [ -n "$S" ]; then find "$N" -exec chsmack -a "$S" {} + || fail label; [ "$(find "$N" -exec chsmack {} + | grep -c -v "access=\\"$S\\"")" = 0 ] || fail label; fi',
    '[ -z "$(find "$N" ! -user "${O%%:*}")" ] || fail label',
    "st installing swap",
    'sync; rm -f "$D/alive"; rm -rf "$P"',
    'mv "$W" "$P" || fail swap',
    'mv "$N" "$W" || { mv "$P" "$W"; fail swap; }',
    "sync; restart",
    "st installing confirm",
    // The new Home writes alive (confirmCommand) a few seconds after it starts.
    "i=0; while [ $i -lt " +
      CONFIRM_SECONDS +
      ' ] && [ "$(cat "$D/alive" 2>/dev/null)" != "$V" ]; do sleep 1; i=$((i + 1)); done',
    'app_launcher -S | grep -q "DclHome001\\.Watcher" || app_launcher -s DclHome001.Watcher >/dev/null 2>&1',
    'if [ "$(cat "$D/alive" 2>/dev/null)" = "$V" ]; then rm -f "$D/sdu-$V.wgt"; st installed \'\'; exit 0; fi',
    // No word from the new Home: the previous files come back and the package stays for a press.
    'rm -rf "$N"; mv "$W" "$N" && mv "$P" "$W"; sync; restart; rm -rf "$N"',
    "st failed rollback",
    'sleep 5; app_launcher -S | grep -q "DclHome001\\.Watcher" || app_launcher -s DclHome001.Watcher >/dev/null 2>&1',
  ].join("\n");

export const installScript = (version: string) => {
  checkVersion(version);
  return [head(version), installBody()].join("\n");
};

// Written by the Home that just started; the install job waits for it before it keeps the new files.
export const confirmCommand = (version: string) => {
  checkVersion(version);
  return [...enterDir, "printf %s " + version + ' > "$D/alive.tmp" && mv "$D/alive.tmp" "$D/alive"'].join("\n");
};

// The script travels base64-encoded as an argument (no shared job file a second job could overwrite while the
// first is still reading it) and runs detached from the exec request.
export const detached = (script: string) =>
  // A folder root made itself is root's; one made by anyone else fails the check in the job's head.
  "[ ! -L " +
  DIR +
  " ] && mkdir -p " +
  DIR +
  " && chmod 755 " +
  DIR +
  " && nohup " +
  inline(script) +
  " </dev/null >/dev/null 2>&1 &";

// The exec server mangles backslashes and quotes in a plain command, so every script goes base64-encoded.
export const inline = (script: string) => "/bin/sh -c \"$(printf %s '" + btoa(script) + "' | base64 -d)\"";

export const parseStatus = (output: string): SduUpdateStatus | null => {
  const fields: Record<string, string> = {};
  for (const line of output.split("\n")) {
    const at = line.indexOf("=");
    if (at > 0) {
      fields[line.slice(0, at)] = line.slice(at + 1).trim();
    }
  }
  const found = STATES.find((value) => value === fields.state);
  if (!found || !VERSION.test(fields.version || "")) {
    return null;
  }
  // A job that says it is running but is gone (power cut, reboot, killed) ended without its last word. An
  // install cut off like that is "interrupted": it is not tried again by itself.
  const stopped = (found === "downloading" || found === "installing") && fields.live !== "1";
  const cut = found === "installing" ? "interrupted" : "stopped";
  return {
    state: stopped ? "failed" : found,
    version: fields.version,
    stage: stopped ? cut : fields.stage || "",
  };
};

// Prints the status file, and live=1 while the job that wrote it still runs in this boot. With no live job, a
// lock older than a minute is left over from a dead one and is removed, so the next job can start.
export const statusCommand = [
  "F=" + DIR + "/status",
  'P=$(sed -n "s/^pid=//p" $F 2>/dev/null); B=$(sed -n "s/^boot=//p" $F 2>/dev/null)',
  "cat $F 2>/dev/null",
  'if [ -n "$P" ] && [ -d /proc/$P ] && [ "$B" = "$(cat /proc/sys/kernel/random/boot_id)" ]; then echo live=1;',
  "else find " + DIR + " -maxdepth 1 -name lock -type d -mmin +1 -exec rmdir {} + 2>/dev/null; fi",
  "true",
].join("\n");

const send = (cmd: string) =>
  requestSaduSystemResult("/exec", { cmd }).then((reply) => {
    if (!reply) {
      throw new Error("No root shell");
    }
  });

export const createSaduUpdateInstaller = (): SduUpdateInstaller => ({
  fetch: (version, sha256) => send(detached(fetchScript(version, sha256))),
  install: (version) => send(detached(installScript(version))),
  confirm: (version) => send(inline(confirmCommand(version))),
  // undefined: no root shell on this TV (or not a TV). null: nothing downloaded yet.
  status: () =>
    requestSaduSystemResult("/exec", { cmd: inline(statusCommand) }).then((reply) =>
      reply ? parseStatus(reply.output || "") : undefined,
    ),
});
