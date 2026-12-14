import type { AppCloseResult } from "../../contracts/apps";

import { requestSaduSystemResult } from "./saduSystem";

const NATIVE_APPS = new Set([
  "org.tizen.netflix-app",
  "org.tizen.browser",
  "com.samsung.tv.gaminghub",
  "com.samsung.tv.knox-browser-win365",
]);
export const canCloseBackgroundApp = (id: string): boolean =>
  !/^(DclHome001|SaduIdle01|vetrotvapp)\./i.test(id) &&
  !/\.(service|svc|watcher)$/i.test(id) &&
  (/^[A-Za-z0-9]{10}\.[A-Za-z0-9_-]+$/.test(id) || NATIVE_APPS.has(id));

export const closeBackgroundCommand = (id: string): string => {
  if (!canCloseBackgroundApp(id)) {
    throw new Error("Protected application");
  }
  const script = `running_apps=$(app_launcher -S)
windows=$(enlightenment_info -topvwins 2>/dev/null)
front_pid=$(printf '%s\\n' "$windows" | awk '$1 ~ /^[0-9]+$/ && $4 ~ /^[0-9]+$/ && $4 > 0 && /(^|[[:space:]])(CL|DV)([[:space:]]|$)/ && !/volume-app|VirtualRemoteControl/ {print $4; exit}')
front_app=$(printf '%s\\n' "$running_apps" | awk -v pid="$front_pid" '$2 == "(" pid ")" {print $1; exit}')
if [ "$front_app" != DclHome001.Home ]; then printf 'sadu-close:active'; exit 0; fi
pid=$(printf '%s\\n' "$running_apps" | awk -v id='${id}' '$1 == id {gsub(/[()]/,"",$2); print $2; exit}')
if [ -z "$pid" ]; then printf 'sadu-close:notRunning'; exit 0; fi
if printf '%s\\n' "$windows" | awk -v pid="$pid" '$4 == pid && /(^|[[:space:]])(CL|DV)([[:space:]]|$)/ {found=1} END {exit !found}'; then printf 'sadu-close:active'; exit 0; fi
if ! app_launcher -k '${id}' >/dev/null 2>&1; then printf 'sadu-close:failed'; exit 0; fi
sleep 1
if app_launcher -S | awk -v id='${id}' '$1 == id {found=1} END {exit !found}'; then printf 'sadu-close:retained'; else printf 'sadu-close:closed'; fi`;
  return `/bin/sh -c "$(printf %s '${btoa(script)}' | base64 -d)"`;
};

export const closeBackgroundApp = async (id: string): Promise<AppCloseResult> => {
  if (!canCloseBackgroundApp(id)) {
    return "unavailable";
  }
  try {
    const result = await requestSaduSystemResult("/exec", { cmd: closeBackgroundCommand(id) });
    if (!result) {
      return "unavailable";
    }
    const match = /sadu-close:(closed|notRunning|active|retained|failed)/.exec(result.output || "");
    return match ? (match[1] as AppCloseResult) : "failed";
  } catch {
    return "failed";
  }
};
