import type { InputSource, InstalledApp } from "../contracts/launcher";
import type { SettingsSnapshot } from "../contracts/preferences";
import { hasRecognizedDevice } from "../shared/inputs/inputSources";

import playerIcon from "./dock-icons/0player.png";
import thmanyahIcon from "./dock-icons/app.png";
import browserIcon from "./dock-icons/browser.png";
import embyIcon from "./dock-icons/emby.png";
import gamingIcon from "./dock-icons/gaminghub.png";
import manualIcon from "./dock-icons/manual.png";
import netflixIcon from "./dock-icons/netflix.png";
import vetroIcon from "./dock-icons/vetro.png";
import youtubeIcon from "./dock-icons/youtube.png";
import alternateYoutubeIcon from "./dock-icons/youtube-noads.png";

const homeLogos: Record<string, string> = {
  "25emanual3.emanual": manualIcon,
  "com.samsung.tv.gaminghub": gamingIcon,
  "tUb3Xq7Lm9.Tube": alternateYoutubeIcon,
  "vetrotvapp.app": vetroIcon,
  "9Ur5IzDKqV.TizenYouTube": youtubeIcon,
  "vYmY3ACVaa.emby": embyIcon,
  "org.tizen.netflix-app": netflixIcon,
  "SL8B277PEZ.Thmanyah": thmanyahIcon,
  "org.tizen.browser": browserIcon,
  "3TVGToDHoQ.ZeroPlayer": playerIcon,
};

export const knownAppLogo = (id: string) => homeLogos[id];
const samsungHome = [
  "9Ur5IzDKqV.TizenYouTube",
  "vYmY3ACVaa.emby",
  "org.tizen.netflix-app",
  "SL8B277PEZ.Thmanyah",
  "org.tizen.browser",
  "3TVGToDHoQ.ZeroPlayer",
] as const;
export const saduAppOrder = (settings: SettingsSnapshot): readonly string[] =>
  settings.saduDockCustomized ? settings.home : samsungHome;
export const LIBRARY_COLUMNS = 6;
export const SADU_HOME_LIMIT = 8;

export const pinnedApps = (
  apps: readonly InstalledApp[],
  ready: boolean,
  settings: SettingsSnapshot,
  fireplaceId = "",
): string[] => {
  if (!ready) {
    return [];
  }
  const present = new Set(apps.map((app) => app.id));
  return saduAppOrder(settings)
    .filter((id) => present.has(id) || id === fireplaceId)
    .slice(0, SADU_HOME_LIMIT);
};

const localizedApps = new Map([
  ["tUb3Xq7Lm9.Tube", "يوتيوب البديل"],
  ["25emanual3.emanual", "دليل المستخدم"],
  ["com.samsung.tv.gaminghub", "مركز الألعاب"],
  ["org.tizen.art-app", "الفن"],
]);

export const libraryApps = (apps: readonly InstalledApp[], pinned: readonly string[] = []) =>
  apps
    .filter((app) => !pinned.includes(app.id))
    .map((app) => {
      const name = localizedApps.get(app.id);
      return name ? { ...app, name } : app;
    });

export const inputKey = (source: InputSource, dock = false) =>
  (dock ? "dock-input:" : "input:") + source.type + ":" + source.number;

export const sourcePin = (source: InputSource) => (source.type === "TV" ? "TV" : "HDMI " + source.number);

export const inputOnHome = (source: InputSource, pins: Readonly<Record<string, boolean>>) =>
  pins[sourcePin(source)] ??
  (source.type !== "TV" && (source.connected === true || source.active === true || hasRecognizedDevice(source)));

export const dockInputs = (
  inputs: readonly InputSource[],
  pins: Readonly<Record<string, boolean>>,
  slots = SADU_HOME_LIMIT,
) => inputs.filter((source) => inputOnHome(source, pins)).slice(0, Math.max(0, slots));
