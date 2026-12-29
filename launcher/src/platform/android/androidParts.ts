import type { PartId, PartsState, TvParts } from "../../shared/lighten/parts";

/**
 * Packages by part, for TVs of TCL and any other maker: what a TV does not have is left out. Never here: `com.tcl.ttvs` (it
 * fetches the TV's own updates as well), `com.tcl.guard` (lets apps start by themselves), and what Parts.java refuses.
 */
export const ANDROID_PARTS: Readonly<Partial<Record<PartId, readonly string[]>>> = {
  ads: [
    "tv.samba.ssm.ui",
    "com.tcl.waterfall.overseas",
    "com.tcl.tv.tclhome_passive",
    "com.tcl.partnercustomizer",
    "com.tcl.messagebox",
    "com.tcl.esticker",
    "com.tcl.interactive",
    "com.tcl.logkit",
    "android.autoinstalls.config.google.gtvpai",
  ],
  voice: ["com.google.android.katniss", "com.tcl.smartalexa"],
  phone: ["com.google.android.apps.mediashell", "com.tcl.miracast"],
  iphone: ["com.realtek.airplay2", "com.mediatek.AirplayAPK", "com.tcl.airplay2"],
  control: ["com.google.android.tv.remote.service"],
  extras: [
    "com.google.android.videos",
    "com.google.android.play.games",
    "com.google.android.youtube.tvmusic",
    "com.tcl.channelplus",
    "com.tcl.ocean.gamecenter",
    "com.tcl.ocean.instructions",
    "com.tcl.repairguide",
    "com.tcl.usercenter",
    "com.tcl.useragreement",
    "com.tcl.t_solo",
    "com.tcl.magiconnectfree",
    "com.tcl.hotelmenu",
    "com.tcl.exhibit",
  ],
};
const IDS = Object.keys(ANDROID_PARTS) as PartId[];
const namesOf = (ids: readonly PartId[]) =>
  ids.reduce<string[]>((all, id) => [...all, ...(ANDROID_PARTS[id] ?? [])], []);

export interface AndroidPartsBridge {
  /** JSON `{ package: on }` of those that are installed, for a JSON list of names. */
  packages(names: string): string;
  /** Makes SDU the Home app with every right it needs; the event "sdu-parts" says { id, ok }. */
  prepare(id: number): void;
  /** Turns packages on and off, part by part: JSON `{ on: [[]], off: [[]] }`; the event "sdu-parts" says { id, ok }. */
  setPackages(change: string, id: number): void;
}

/** The TV asks its owner first, and he may be in the kitchen. */
const LONGEST_MS = 90_000;

const parse = (text: string): Record<string, unknown> => {
  try {
    const value: unknown = JSON.parse(text);
    return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

export const createAndroidParts = (bridge: AndroidPartsBridge): TvParts => {
  let last = 0;
  const answer = (ask: (id: number) => void) =>
    new Promise<boolean>((resolve) => {
      const id = ++last;
      const end = (ok: boolean) => {
        window.clearTimeout(timer);
        window.removeEventListener("sdu-parts", heard);
        resolve(ok);
      };
      const heard = (event: Event) => {
        const said = (event as CustomEvent<{ id: number; ok: boolean }>).detail;
        if (said.id === id) {
          end(said.ok);
        }
      };
      const timer = window.setTimeout(() => end(false), LONGEST_MS);
      window.addEventListener("sdu-parts", heard);
      ask(id);
    });
  const read = (): PartsState => {
    const there = parse(bridge.packages(JSON.stringify(namesOf(IDS))));
    return IDS.reduce<PartsState>((all, id) => {
      const installed = (ANDROID_PARTS[id] ?? []).filter((name) => name in there);
      return installed.length ? { ...all, [id]: installed.some((name) => there[name] === true) } : all;
    }, {});
  };
  return {
    prepare: () => answer((id) => bridge.prepare(id)),
    read: () => Promise.resolve(read()),
    async set(change) {
      const names = (on: boolean) => IDS.filter((id) => change[id] === on).map((id) => ANDROID_PARTS[id] ?? []);
      const done = await answer((id) => bridge.setPackages(JSON.stringify({ off: names(false), on: names(true) }), id));
      const now = read();
      return done && IDS.every((id) => change[id] === undefined || now[id] === undefined || now[id] === change[id]);
    },
  };
};
