// Brings the optional native watcher up to the copy this launcher carries (sadu-watcher/SaduMotionIdle.dll, added
// to the release package by sdu/tv-tools/build_release_asset.py). The TV's self-update replaces only the launcher
// files, and the install job is written by the launcher that was installed before, so the new watcher is put in
// place here, by the new launcher, after it starts.
// Rules: only where the watcher is already installed; one attempt per bundled build (sha256 in applied/failed);
// nothing while a launcher update is still being confirmed or while the Sadu idle screen shows (the watcher holds
// the app to return to); the previous watcher comes back if the new one does not keep running.
// No imports: saduUpdate.ts already imports saduSystem.ts, which sends this job.

export interface WatcherUpdatePaths {
  bundled: string;
  home: string;
  idleLock: string;
  updateLock: string;
}

export const WATCHER_PATHS: WatcherUpdatePaths = {
  bundled: "/opt/usr/apps/DclHome001/res/wgt/sadu-watcher/SaduMotionIdle.dll",
  home: "/opt/usr/share/sadu-home",
  idleLock: "/tmp/sadu-global-idle.lock",
  updateLock: "/opt/usr/share/sadu-home/update/lock",
};

// Seconds to wait for a launcher update to finish its confirmation (saduUpdate.ts waits up to 90 s).
const UPDATE_WAIT_SECONDS = 150;

export const watcherUpdateScript = (paths: WatcherUpdatePaths = WATCHER_PATHS) =>
  [
    // The exec server runs with umask 000 and sadu-home is writable by every app: work only in a folder root made
    // and checked (not a link, root-owned, mode 700), the way saduUpdate.ts checks its own.
    "umask 077",
    "H0=" +
      paths.home +
      "; WD=$H0/watcher-update; B=" +
      paths.bundled +
      "; I=$H0/motion/SaduMotionIdle.dll; L=" +
      paths.idleLock,
    '[ ! -L "$WD" ] || exit 0',
    '[ -d "$WD" ] || mkdir "$WD" 2>/dev/null',
    'cd "$WD" 2>/dev/null && [ "$(stat -c %u:%a .)" = 0:700 ] || exit 0',
    // A lock from before the TV was switched on belongs to nobody any more.
    "M=$(($(cut -d. -f1 /proc/uptime 2>/dev/null || echo 600) / 60 + 1)); [ \"$M\" -lt 10 ] || M=10",
    "find . -maxdepth 1 -name lock -type d -mmin +$M -exec rmdir {} + 2>/dev/null",
    "mkdir lock 2>/dev/null || exit 0",
    "trap 'rmdir lock' EXIT",
    "i=0; while [ -d " +
      paths.updateLock +
      " ] && [ $i -lt " +
      UPDATE_WAIT_SECONDS +
      " ]; do sleep 1; i=$((i + 1)); done",
    // A launcher rollback takes the bundled copy away with it; a TV without the watcher is never given one.
    '[ -f "$B" ] && [ -f "$I" ] && [ -f "$H0/motion/SaduMotionIdle.runtimeconfig.json" ] && [ -f "$H0/sadu-idle-watch.sh" ] || exit 0',
    'H=$(sha256sum "$B" | cut -d" " -f1); [ ${#H} = 64 ] || exit 0',
    '[ "$(cat applied 2>/dev/null)" != "$H" ] && [ "$(cat failed 2>/dev/null)" != "$H" ] || exit 0',
    'mark() { printf %s "$H" > "$1.tmp" && mv "$1.tmp" "$1"; }',
    'start() { nohup /bin/sh -c "$(cat "$H0/sadu-idle-watch.sh")" >"$H0/idle-watch.log" 2>&1 </dev/null & }',
    // Only the watcher's own script is stopped (the same check deploy_app_profiles.py makes), then its lock must go.
    'stopw() { P=$(cat "$L/pid" 2>/dev/null); case "$P" in ""|*[!0-9]*) ;; *) C=$(tr "\\000" " " < /proc/$P/cmdline 2>/dev/null); case "$C" in *"$L"*SaduMotionIdle.dll*) kill -TERM "$P" 2>/dev/null;; esac;; esac; j=0; while [ -d "$L" ] && [ $j -lt 5 ]; do sleep 1; j=$((j + 1)); done; [ ! -d "$L" ]; }',
    // The script holds the lock and waits on dotnet; when dotnet ends, the script ends and frees the lock.
    'alive() { P=$(cat "$L/pid" 2>/dev/null); [ -n "$P" ] && [ -d "/proc/$P" ] && pgrep -P "$P" >/dev/null 2>&1; }',
    'restore() { [ -f prev ] && cp -f prev "$I"; }',
    // A power cut during an earlier attempt of this build: put the previous watcher back and do not try again.
    'if [ "$(cat pending 2>/dev/null)" = "$H" ]; then stopw; restore; mark failed; : > pending; start; exit 0; fi',
    'if [ "$(sha256sum "$I" | cut -d" " -f1)" = "$H" ]; then mark applied; exit 0; fi',
    // By the name of the process: the cleanup Home sends at the same moment has this name in its text.
    'ps -eo comm | grep -q "^SaduIdle01" && exit 0',
    // Home itself is the idle screen over an app: only the running watcher knows which app to bring back.
    "[ -e /tmp/sadu-idle-shown ] && exit 0",
    'cp -f "$B" new && [ "$(sha256sum new | cut -d" " -f1)" = "$H" ] || exit 0',
    'cp -f "$I" prev || exit 0',
    "mark pending",
    "stopw || { : > pending; exit 0; }",
    'cp -f new "$I" || { restore; : > pending; start; exit 0; }',
    "start",
    "sleep 4; alive && { sleep 6; alive; } && { mark applied; : > pending; exit 0; }",
    "stopw; restore; mark failed; : > pending; start",
  ].join("\n");

// Sent with the first cleanup after Home starts or comes back; it runs detached, so the request returns at once.
export const watcherUpdateCommand = (paths: WatcherUpdatePaths = WATCHER_PATHS) =>
  "nohup /bin/sh -c \"$(printf %s '" +
  btoa(watcherUpdateScript(paths)) +
  "' | base64 -d)\" </dev/null >/dev/null 2>&1 &";
