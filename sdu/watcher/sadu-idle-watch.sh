#!/bin/sh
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
