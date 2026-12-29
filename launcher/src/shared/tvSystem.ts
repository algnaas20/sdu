import type { SduReleaseSource, SduUpdateInstaller } from "../contracts/updates";

import type { TvCameras } from "./cameras/cameras";
import type { TvCopy } from "./copySettings/copySettings";
import type { TvGoals } from "./goals/goals";
import type { TvParts } from "./lighten/parts";
import type { TvRadio } from "./ownTiles/radioPlayer";
import type { TvPrayers } from "./prayer/prayerCall";

// What differs between the TVs SDU runs on: the maker's name in the interface, the app store, the settings only the
// Samsung build can apply, and where the system status comes from. Samsung is the default; the Android shell
// replaces it before the launcher starts (launcher/src/android/installAndroidPlatform.ts).

export interface TvHealth {
  readonly availableMb: number;
  /** Apps left running in the background, when the TV lets SDU see them. */
  readonly background?: readonly string[];
  /** Processor use in percent, when the TV lets SDU read it. */
  readonly cpu?: number;
  readonly totalMb: number;
  /** Samsung only: whether the SDU watcher answers. */
  readonly watcher?: boolean;
}

export type CastKind = "iphone" | "phone";

/** Casting receivers; a kind is missing when the TV has none for it. */
export interface CastingState {
  readonly busy?: CastKind;
  readonly error?: "failed" | "notAllowed";
  readonly iphone?: boolean;
  readonly phone?: boolean;
}

export interface TvCasting {
  /** Opens the screen a phone connects to, turning the receiver on first. */
  open(kind: CastKind): void;
  read(): CastingState;
  set(kind: CastKind, on: boolean): void;
}

/** What the owner chose for the remote's keys over every app, and for a TV nobody is at. */
export interface RemoteChoice {
  /** Hours without the remote after which the TV is turned off; 0 is never. */
  readonly awayHours: number;
  /** How much of the picture the glass lets through, percent. */
  readonly glassClarity: number;
  readonly keyboard: boolean;
  readonly settingsMenu: boolean;
  readonly volumeBar: boolean;
}

export interface TvSystem {
  /** Maker in Latin letters, e.g. "Samsung", "TCL". */
  readonly brand: string;
  /** Maker as Arabic text shows it, e.g. «سامسونج», "TCL". */
  readonly brandArabic: string;
  /** The way to the owner's recorder, where the app around the page can reach one. */
  readonly cameras?: TvCameras;
  /** Phone and iPhone casting switches, where SDU can turn them on and off. */
  readonly casting?: TvCasting;
  /** Hands the owner's idle choice to the TV's own screen saver, where SDU is one (Android). */
  readonly configureIdle?: (enabled: boolean, minutes: number) => void;
  /** Hands over what the remote's keys do over other apps, where the app itself hears them (Android). */
  readonly configureRemote?: (choice: RemoteChoice) => void;
  /** The way to his other TVs, for the settings. */
  readonly copy?: TvCopy;
  /** Closes the given background apps; resolves to how many closed. Missing where the TV does not allow it. */
  freeMemory?(apps: readonly string[]): Promise<number>;
  /** The way to tell of a goal over other apps, where the TV has one. */
  readonly goals?: TvGoals;
  /** Back on Home: out to the maker's own Home, where SDU is an app among the others (LG). */
  leave?(): void;
  /**
   * SDU is one app among the others (LG): it can say nothing over them, and the TV tells it nothing of what hangs on its
   * plugs. What would need that is not offered.
   */
  readonly ordinaryApp?: boolean;
  /** What the maker put on the TV beside, and the way to turn it off, where SDU has one. */
  readonly parts?: TvParts;
  /** Whether the owner has allowed SDU what needs it once (Android's ADB service), and the way to ask him. */
  readonly permission?: { allowed(): boolean; ask(): void; refused(): boolean };
  /** The remote is a pointer too: what it points at is what the remote stands on (LG). */
  readonly pointer?: boolean;
  /** The way to call to prayer over other apps, where the TV has one. */
  readonly prayers?: TvPrayers;
  /** Plays a stream itself, where the page would fall silent under the idle card. */
  readonly radio?: TvRadio;
  readHealth?(): Promise<TvHealth | undefined>;
  /** True while the TV's own idle screen lies over Home: the page is hidden, yet nobody watches anything else. */
  readonly resting?: () => boolean;
  /** Settings that need the Samsung watcher: picture per app, remote keys, background close, idle over HDMI, sleep. */
  readonly samsungFeatures: boolean;
  /** Where the TV draws the idle card itself: what it says from now on (SaduIdle/idleFeed.ts), as JSON. */
  readonly showIdle?: (feed: string) => void;
  /** App store name, e.g. "Samsung", "Google Play". */
  readonly store: string;
  /** True when the TV's own screen saver is SDU's idle screen (Android), so Home need not keep the time itself. */
  readonly systemIdle?: () => boolean;
  /** This TV type's own releases and installer; Samsung's when missing. */
  readonly updates?: {
    /** Only the computer it came from can bring a newer one (LG): no choice of when to install. */
    byComputer?: boolean;
    installer: SduUpdateInstaller;
    release: SduReleaseSource;
    version: string;
  };
}

const SAMSUNG: TvSystem = { brand: "Samsung", brandArabic: "سامسونج", store: "Samsung", samsungFeatures: true };

let current: TvSystem = SAMSUNG;

export const tvSystem = () => current;

export const setTvSystem = (system: TvSystem) => {
  current = system;
};

/**
 * Text variables for the maker and the store: {{brand}} and {{store}}. On other makers' TVs the older {{samsung}}
 * texts («واجهة Samsung الرئيسية») name that maker too; on Samsung it keeps its fixed spelling.
 */
export const tvTextVariables = (language: string) => ({
  brand: language.startsWith("ar") ? current.brandArabic : current.brand,
  store: current.store,
  ...(current.samsungFeatures ? {} : { samsung: current.brand }),
});

/** Arabic name of an Android TV maker, from Build.MANUFACTURER; unknown makers keep their own spelling. */
export const brandArabicName = (maker: string) =>
  ({ samsung: "سامسونج", lg: "إل جي", sony: "سوني", xiaomi: "شاومي", hisense: "هايسنس", philips: "فيليبس" })[
    maker.toLowerCase()
  ] ?? maker;
