// Gives a Samsung TV its on-screen keyboard back. `com.samsung.tv.sboard-app` is S-Board, the keyboard every app opens
// for a text field; the tuning guide took it for "Daily Board" and turned it off (December 2026), so nothing could be
// typed in Emby or the browser. This puts it back once and takes its name out of the boot scripts that turned it off.
// Rules: only where the TV itself names it as its keyboard; only scripts that belong to root; once per start of the TV.
// No imports: saduSystem.ts sends this job.

export interface KeyboardPaths {
  database: string;
  done: string;
  home: string;
}

export const KEYBOARD_PATHS: KeyboardPaths = {
  database: "/opt/dbspace/.pkgmgr_parser.db",
  done: "/tmp/sadu-keyboard-checked",
  home: "/opt/usr/share/sadu-home",
};

export const keyboardRepairScript = ({ database, done, home }: KeyboardPaths = KEYBOARD_PATHS) =>
  [
    "umask 077",
    `[ ! -e ${done} ] || exit 0`,
    `K=com.samsung.tv.sboard-app; D=${database}; R=${home}`,
    'vconftool get db/isf/input_keyboard_uuid 2>/dev/null | grep -qF "$K" || exit 0',
    "W=$(mktemp -d) || exit 0",
    'trap \'rm -f "$W/new"; rmdir "$W"\' EXIT',
    // The scripts name the app in plain lines and once more inside a base64 SQL line. "sadu.none" is no app at all.
    'for F in "$R"/apply-*.sh; do',
    '  [ -f "$F" ] && [ ! -L "$F" ] && [ "$(stat -c %u "$F")" = "$(id -u)" ] || continue',
    '  T=$(cat "$F"); N=$(printf "%s\\n" "$T" | sed "s/$K/sadu.none/g")',
    "  B=$(printf '%s\\n' \"$N\" | sed -n \"s/^printf %s '\\([A-Za-z0-9+\\/=]*\\)' | base64 -d .*/\\1/p\" | head -n 1)",
    '  if [ -n "$B" ]; then Q=$(printf %s "$B" | base64 -d); case "$Q" in *"$K"*)',
    '    E=$(printf %s "$Q" | sed "s/$K/sadu.none/g" | base64 | tr -d "\\n"); N=$(printf "%s\\n" "$N" | sed "s|$B|$E|");;',
    "  esac; fi",
    '  [ "$N" = "$T" ] && continue',
    '  printf "%s\\n" "$N" > "$W/new" && sh -n "$W/new" && cat "$W/new" > "$F"',
    "done",
    'off() { [ "$(sqlite3 -readonly "$D" "SELECT app_disable FROM package_app_info WHERE app_id=\'$K\';")" = true ]; }',
    "if off; then",
    "  sqlite3 -bail \"$D\" \"BEGIN IMMEDIATE; UPDATE package_app_info SET app_disable='false' WHERE app_id='$K'; COMMIT;\"",
    '  pkgcmd -A -t app -n "$K" --global >/dev/null 2>&1',
    // The input service looked for its keyboard when the TV started and did not find it: it looks again now.
    "  systemctl restart scim.service >/dev/null 2>&1",
    "fi",
    `off || : > ${done}`,
  ].join("\n");

export const keyboardRepairCommand = (paths: KeyboardPaths = KEYBOARD_PATHS) =>
  "nohup /bin/sh -c \"$(printf %s '" +
  btoa(keyboardRepairScript(paths)) +
  "' | base64 -d)\" </dev/null >/dev/null 2>&1 &";
