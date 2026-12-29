import type { Luna } from "./luna";

/** One app an LG TV may have. LG lets an app ask about another one by name, but gives no list of all of them. */
export interface WebosApp {
  readonly ar?: string;
  readonly id: string;
  readonly name: string;
  /** Drawn from SDU's own file, for the apps whose logo it carries. */
  readonly picture?: string;
}

// The ids are from owners' own lists, LG publishes none: one that is wrong or gone only means that the app never shows.
export const WEBOS_APPS: readonly WebosApp[] = [
  { id: "youtube.leanback.v4", name: "YouTube", picture: "youtube-mark.webp" },
  { id: "netflix", name: "Netflix", picture: "netflix-mark.webp" },
  { id: "amazon", name: "Prime Video" },
  { id: "com.disney.disneyplus-prod", name: "Disney+" },
  { id: "com.apple.appletv", name: "Apple TV" },
  { id: "spotify-beehive", name: "Spotify" },
  { id: "cdp-30", name: "Plex" },
  { id: "tv.twitch.tv.starshot.lg", name: "Twitch" },
  { id: "com.webos.app.browser", name: "Browser", ar: "المتصفح", picture: "browser.png" },
  { id: "com.webos.app.mediadiscovery", name: "Photos and videos", ar: "الصور والفيديو" },
  { id: "com.webos.app.miracast", name: "Screen share", ar: "مشاركة الشاشة" },
  { id: "com.palm.app.settings", name: "TV settings", ar: "إعدادات الشاشة" },
];
export const WEBOS_LIVE_TV = "com.webos.app.livetv";
export const webosHdmi = (port: number) => "com.webos.app.hdmi" + port;

/** Which of these the TV says it has. What it will not speak about is not shown: a tile has to lead somewhere. */
export const readPresent = async (luna: Luna, ids: readonly string[]): Promise<readonly string[]> => {
  const present = await Promise.all(
    ids.map((appId) =>
      luna.ask("luna://com.webos.applicationManager/getAppLoadStatus", { appId }).then(
        (reply) => reply.exist === true,
        () => false,
      ),
    ),
  );
  return ids.filter((_, index) => present[index]);
};

export const readWebosApps = async (luna: Luna, arabic: boolean) => {
  const present = new Set(
    await readPresent(
      luna,
      WEBOS_APPS.map(({ id }) => id),
    ),
  );
  return WEBOS_APPS.filter(({ id }) => present.has(id)).map(({ ar, id, name, picture }) => ({
    id,
    name: arabic && ar ? ar : name,
    packageId: id,
    ...(picture ? { iconPath: "assets/dock/" + picture } : {}),
  }));
};
