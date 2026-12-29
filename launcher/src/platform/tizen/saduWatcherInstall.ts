import { asciiBase64 } from "./saduWatcherStart";
import { WATCHER_PATHS } from "./saduWatcherUpdate";

// Puts the small program beside Home (menu, volume bar, idle screen and notices over other apps) on a new TV, so that whoever
// installs SDU need not. The program itself lies in SDU's package; its two companions are here, the same as in sdu/watcher
// (saduWatcherInstall.test.ts compares them).

export const WATCHER_RUNTIME =
  '{"runtimeOptions":{"tfm":"net6.0","framework":{"name":"Microsoft.NETCore.App","version":"6.0.0"},"rollForward":"LatestMinor"}}\n';

export const WATCH_SCRIPT = `#!/bin/sh
if [ -f /opt/usr/share/sadu-home/optional-features-enabled ] && [ -f /opt/usr/share/sadu-home/apply-optional-features.sh ]; then /bin/sh -c "$(cat /opt/usr/share/sadu-home/apply-optional-features.sh)"; fi
# Samsung tuning chosen by the owner (SAMSUNG-TUNING.md); the hook checks its own enabled flag. Run only a
# root-owned file that is not a link: other apps can write in this folder.
T=/opt/usr/share/sadu-home/apply-samsung-tuning.sh
if [ -f "$T" ] && [ ! -L "$T" ] && [ "$(stat -c %u "$T")" = 0 ]; then /bin/sh -c "$(cat /opt/usr/share/sadu-home/apply-samsung-tuning.sh)"; fi
# One local motion detector. Exit restores the native OLED fallback.
LOCK=/tmp/sadu-global-idle.lock
if [ -f "$LOCK/pid" ] && kill -0 "$(cat "$LOCK/pid")" 2>/dev/null; then exit 0; fi
mkdir -p "$LOCK"
echo $$ > "$LOCK/pid"
cleanup() {
    enabled=$(sed -n 's/^enabled=//p' /opt/usr/share/sadu-home/idle-config)
    case "$enabled" in 0|1) ;; *) enabled=1 ;; esac
    vconftool set -t int db/menu/system/auto_protection_time "$enabled" -f >/dev/null 2>&1
    rm -f "$LOCK/pid" /tmp/sadu-motion-ready
    rmdir "$LOCK" 2>/dev/null
}
trap cleanup EXIT
trap 'kill "$child" 2>/dev/null; exit 0' INT TERM
/usr/bin/dotnet /opt/usr/share/sadu-home/motion/SaduMotionIdle.dll >/dev/null 2>&1 &
child=$!
wait "$child"
`;

/**
 * Does nothing where a watcher is, and goes on where an earlier try ended half way. The files are made in a folder only root can
 * enter, and moved to their places when they are whole; Home starts the watcher once its script is there, which is therefore last.
 */
export const watcherInstallScript = (
  { bundled, home } = WATCHER_PATHS,
  runtimes = "/usr/share/dotnet/shared/Microsoft.NETCore.App",
) =>
  [
    "umask 077",
    `H=${home}; B=${bundled}; M=$H/motion; S=$H/sadu-idle-watch.sh; N=$H/watcher-new`,
    // Without .NET 6 there is no watcher for this TV, and nothing is missing.
    `ls -d ${runtimes}/6.0.* >/dev/null 2>&1 || exit 0`,
    '[ -f "$M/SaduMotionIdle.dll" ] && [ -f "$S" ] && exit 0',
    '[ -f "$B" ] && [ ! -L "$H" ] || exit 1',
    '[ -d "$H" ] || mkdir "$H" || exit 1',
    // Every app may write here: from now on none can take away or replace what is not its own.
    'chmod 1777 "$H" || exit 1',
    'mine() { [ ! -L "$1" ] && [ -d "$1" ] && [ "$(stat -c %u "$1")" = "$(id -u)" ]; }',
    '[ -e "$N" ] || [ -L "$N" ] || mkdir "$N" || exit 1',
    'mine "$N" && chmod 700 "$N" || exit 1',
    '[ -e "$M" ] || [ -L "$M" ] || mkdir "$M" || exit 1',
    'mine "$M" && chmod 755 "$M" || exit 1',
    `printf %s '${asciiBase64(WATCHER_RUNTIME)}' | base64 -d > "$N/runtime" || exit 1`,
    `printf %s '${asciiBase64(WATCH_SCRIPT)}' | base64 -d > "$N/script" || exit 1`,
    'cp "$B" "$N/dll" && [ "$(sha256sum < "$B")" = "$(sha256sum < "$N/dll")" ] || exit 1',
    'chmod 644 "$N/runtime" "$N/dll" "$N/script" || exit 1',
    'mv -f "$N/runtime" "$M/SaduMotionIdle.runtimeconfig.json" && mv -f "$N/dll" "$M/SaduMotionIdle.dll" && mv -f "$N/script" "$S"',
  ].join("\n");
