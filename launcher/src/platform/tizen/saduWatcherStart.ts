// The one root command that keeps the optional native watcher running. Home sends it while it is on screen and the
// background service (service/index.ts) sends it every minute, so a watcher that stopped or hung comes back without
// a visit to Home. Nothing here starts a watcher on a TV that does not have one (no watch script, nothing runs).
// sadu-home is writable by every app (the exec server runs with umask 000): the folder gets the sticky bit and every
// file root runs from it loses write access for others, so no other app can swap them; a watch script that root does
// not own is never run.

const HOME = "/opt/usr/share/sadu-home";
const LOCK = "/tmp/sadu-global-idle.lock";
// Written every 5 s by watchers from SDU 1.0.3 on (SaduMotionIdle.cs).
const BEAT = "/tmp/sadu-watcher-beat";
// A watcher that has beaten once and then stayed silent this long is hung.
const HUNG_SECONDS = 90;

export const watcherStartScript = [
  "R=" + HOME + "; F=$R/sadu-idle-watch.sh; L=" + LOCK + "; B=" + BEAT,
  '[ -f "$F" ] && [ ! -L "$F" ] && [ "$(stat -c %u "$F")" = 0 ] || exit 0',
  '[ ! -L "$R" ] && chmod +t "$R" 2>/dev/null',
  'for f in "$F" "$R"/apply-*.sh; do [ -f "$f" ] && [ ! -L "$f" ] && [ "$(stat -c %u "$f")" = 0 ] && chmod go-w "$f"; done',
  'if [ -d "$R/motion" ] && [ ! -L "$R/motion" ] && [ "$(stat -c %u "$R/motion")" = 0 ]; then chmod 755 "$R/motion"; chmod go-w "$R"/motion/* 2>/dev/null; fi',
  // The watch script runs this hook without looking whose it is; one that root did not write is put out of its way.
  'H="$R/apply-optional-features.sh"; if [ -e "$H" ] || [ -L "$H" ]; then if [ -L "$H" ] || [ "$(stat -c %u "$H")" != 0 ]; then mv "$H" "$H.refused"; fi; fi',
  // While the watcher update job (saduWatcherUpdate.ts) swaps the watcher it starts it itself; a lock older than
  // 10 minutes, or than this start of the TV, is left from a power cut and no longer holds the start back.
  'M=$(($(cut -d. -f1 /proc/uptime) / 60 + 1)); [ "$M" -lt 10 ] || M=10',
  '[ -z "$(find "$R/watcher-update" -maxdepth 1 -name lock -type d -mmin -$M 2>/dev/null)" ] || exit 0',
  // A lock whose pid now belongs to another process (the watcher was killed, the pid reused) is not the watcher's.
  'P=$(cat "$L/pid" 2>/dev/null); case "$P" in ""|*[!0-9]*) P="";; esac',
  'if [ -n "$P" ]; then case "$(tr "\\000" " " < /proc/$P/cmdline 2>/dev/null)" in *"$L"*SaduMotionIdle.dll*) ;; *) rm -f "$L/pid"; rmdir "$L" 2>/dev/null; P="";; esac; fi',
  // Hung: this watcher beat at least once (beat newer than its script) and has been silent since. After standby
  // the beat is old for a few seconds although the watcher runs, so it must stay silent 6 s more. Its dotnet is
  // then stopped; the script ends by itself and frees the lock, and the next pass starts a new watcher.
  'if [ -n "$P" ] && [ -f "$B" ]; then N=$(date +%s); T=$(stat -c %Y "$B"); S=$(stat -c %Y /proc/$P); if [ "$T" -ge "$S" ] && [ $((N - T)) -gt ' +
    HUNG_SECONDS +
    ' ]; then sleep 6; if [ "$(stat -c %Y "$B")" = "$T" ]; then for c in $(pgrep -P "$P"); do kill -9 "$c" 2>/dev/null; done; fi; exit 0; fi; fi',
  '[ -n "$P" ] && exit 0',
  'nohup /bin/sh -c "$(cat "$F")" >"$R/idle-watch.log" 2>&1 </dev/null &',
].join("\n");

// The background service runs on the TV's own script engine, which may lack btoa; the script is plain ASCII.
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
export const asciiBase64 = (text: string) => {
  let out = "";
  for (let i = 0; i < text.length; i += 3) {
    const a = text.charCodeAt(i);
    const b = i + 1 < text.length ? text.charCodeAt(i + 1) : 0;
    const c = i + 2 < text.length ? text.charCodeAt(i + 2) : 0;
    const n = (a << 16) | (b << 8) | c;
    out += ALPHABET[(n >> 18) & 63] + ALPHABET[(n >> 12) & 63];
    out += i + 1 < text.length ? ALPHABET[(n >> 6) & 63] : "=";
    out += i + 2 < text.length ? ALPHABET[n & 63] : "=";
  }
  return out;
};

// base64-encoded: the exec server mangles quotes and backslashes in a plain command.
export const watcherStartCommand = "/bin/sh -c \"$(printf %s '" + asciiBase64(watcherStartScript) + "' | base64 -d)\"";
