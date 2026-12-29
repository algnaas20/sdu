import type { InputSource, InstalledApp } from "../contracts/launcher";
import type { SettingsSnapshot } from "../contracts/preferences";
import { hasRecognizedDevice } from "../shared/inputs/inputSources";

// Dock logos are files next to index.html, not inlined into the bundle.
const dockIcon = (file: string) => "assets/dock/" + file;
const playerIcon = dockIcon("0player-mark.webp");
const thmanyahIcon = dockIcon("app-mark.webp");
const browserIcon = dockIcon("browser.png");
const embyIcon = dockIcon("emby.png");
const gamingIcon = dockIcon("gaminghub-mark.webp");
const manualIcon = dockIcon("manual-mark.webp");
const netflixIcon = dockIcon("netflix-mark.webp");
const vetroIcon = dockIcon("vetro.png");
const youtubeIcon = dockIcon("youtube-mark.webp");
const quranIcon = dockIcon("quran-mark.webp");
const guestsIcon = dockIcon("guests-mark.svg");
// TizenTube (YouTube without ads) on both TVs: the red logo, so it is not confused with the official YouTube.
const tizenTubeIcon = dockIcon("tizentube.png");

const homeLogos: Record<string, string> = {
  "25emanual3.emanual": manualIcon,
  "com.samsung.tv.gaminghub": gamingIcon,
  "vetrotvapp.app": vetroIcon,
  "9Ur5IzDKqV.TizenYouTube": tizenTubeIcon,
  "vYmY3ACVaa.emby": embyIcon,
  "org.tizen.netflix-app": netflixIcon,
  "SL8B277PEZ.Thmanyah": thmanyahIcon,
  "org.tizen.browser": browserIcon,
  "3TVGToDHoQ.ZeroPlayer": playerIcon,
  // Android TV builds of the same apps (SDU Android); the others use the TV banner the shell serves.
  "io.gh.reisxd.tizentube.cobalt": tizenTubeIcon,
  "com.google.android.youtube.tv": youtubeIcon,
  "com.netflix.ninja": netflixIcon,
  "com.thmanyah.shasha.tv": thmanyahIcon,
  // LG's names for them.
  netflix: netflixIcon,
  "youtube.leanback.v4": youtubeIcon,
  "com.webos.app.browser": browserIcon,
  // SDU's own buttons (shared/ownTiles/ownTiles.ts).
  "sdu:quran": quranIcon,
  "sdu:guests": guestsIcon,
};

export const knownAppLogo = (id: string) => homeLogos[id];

/** Marks without a ground of their own sit in glass of their app's colour; the others are pictures that fill the tile. */
const markTints: Readonly<Record<string, string>> = {
  [playerIcon]: "#d9a43a",
  [thmanyahIcon]: "#9aa3b8",
  [gamingIcon]: "#b0148a",
  [manualIcon]: "#ff8233",
  [netflixIcon]: "#c40812",
  [youtubeIcon]: "#ff3b3b",
  [quranIcon]: "#a8622f",
  [guestsIcon]: "#c98a4b",
};
export const knownAppTint = (logo: string) => markTints[logo];
const samsungHome = [
  "9Ur5IzDKqV.TizenYouTube",
  "vYmY3ACVaa.emby",
  "org.tizen.netflix-app",
  "SL8B277PEZ.Thmanyah",
  "org.tizen.browser",
  "3TVGToDHoQ.ZeroPlayer",
] as const;
// The dock of the owner's TCL (its previous launcher, as on screen 2026-12-18). Each TV keeps only the apps it has.
const androidHome = [
  "io.gh.reisxd.tizentube.cobalt",
  "com.thmanyah.shasha.tv",
  "com.az.tv.rtarabic",
  "net.mbc.shahidTV",
  "com.netflix.ninja",
  "com.disneyplus.mea",
  "com.google.android.youtube.tv",
] as const;
const webosHome = [
  "youtube.leanback.v4",
  "netflix",
  "com.disney.disneyplus-prod",
  "amazon",
  "com.apple.appletv",
] as const;
const defaultHome = [...samsungHome, ...androidHome, ...webosHome];
export const saduAppOrder = (settings: SettingsSnapshot): readonly string[] =>
  settings.saduDockCustomized ? settings.home : defaultHome;
export const LIBRARY_COLUMNS = 6;
export const SADU_HOME_LIMIT = 8;
/**
 * One of SDU's own buttons turned on stands at the end of the row, and he moves it from there; turned off, it is gone.
 * A full row stays as it is (`used`: how many places are taken), and the button is among all apps.
 */
export const rowWith = (settings: SettingsSnapshot, id: string, on: boolean, used: number) => {
  const row = saduAppOrder(settings);
  if (on ? used >= SADU_HOME_LIMIT || row.includes(id) : !row.includes(id)) {
    return {};
  }
  return { home: on ? [...row, id] : row.filter((app) => app !== id), saduDockCustomized: true };
};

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
