import type { Alerts } from "../alerts";

/** Whose adhan: the Haram in Makkah, the Prophet's Mosque, the old one of Riyadh, or the notice without a voice. */
export const ADHANS = ["haram", "quba", "najdi", "none"] as const;
export type Adhan = (typeof ADHANS)[number];

/** Who calls, and from which mosque. */
export type Muezzin = "majed" | "mulla" | "sunbul" | "surayhi";
export type Mosque = "haram" | "nabawi" | "quba" | "turki";

export interface AdhanSound {
  readonly mosque: Mosque;
  readonly muezzin: Muezzin;
  readonly url: string;
  /** So that one is as loud as the other, 0 to 1. */
  readonly volume: number;
}
/** The same for a TV that calls by itself: its names as they are shown. */
export interface PlannedSound extends Pick<AdhanSound, "url" | "volume"> {
  readonly by: string;
}

export interface PrayerMoment {
  readonly at: number;
  /** Its adhan has a sentence more than the others. */
  readonly fajr: boolean;
  readonly name: string;
  /** The hour as Home writes it. */
  readonly time: string;
}

/** Everything a TV needs to call by itself, also over other apps and while Home sleeps. */
export interface PrayerPlan {
  readonly alerts: Alerts;
  /** The apps over which he wants none, when he left some out. */
  readonly except: readonly string[];
  /** Missing: the notice alone, without a voice. */
  readonly fajr?: PlannedSound;
  readonly moments: readonly PrayerMoment[];
  readonly usual?: PlannedSound;
  readonly words: { readonly stop: string; readonly title: string };
}

/** How a TV calls outside Home; missing where it cannot, and then Home calls while it is on the screen. */
export interface TvPrayers {
  /** Brings the app back that was there before Home came up for the adhan. */
  back?(): void;
  configure(plan: PrayerPlan): void;
  /** The TV shows it over everything, Home included: the page keeps quiet. */
  everywhere(): boolean;
  /** Shows a call now, in the look it has over other apps: the dawn's, or the next of the others. */
  sample?(fajr: boolean): void;
  /** Home was brought up for the adhan just now. */
  wanted?(): Promise<boolean>;
}

const FILES = "https://archive.org/download/";
// The recordings are not SDU's to hand out: each TV fetches its one from the Internet Archive, and only when he wants
// it. The numbers bring them to one loudness.
// Sheikh Ali Ahmed Mulla, 2013.
const DAWN_HARAM: AdhanSound = {
  muezzin: "mulla",
  mosque: "haram",
  url:
    FILES +
    "MakkahFajrAdhan6913SheikhAliMullah/" +
    encodeURIComponent("Makkah Fajr Adhan 6-9-13 Sheikh Ali Mullah.mp3"),
  volume: 0.86,
};
const VOICES: Record<Exclude<Adhan, "none">, { readonly fajr: AdhanSound; readonly usual: AdhanSound }> = {
  // Sheikh Ali Ahmed Mulla, 1435.
  haram: {
    usual: {
      muezzin: "mulla",
      mosque: "haram",
      url: FILES + "2381435238435/" + encodeURIComponent("اذان المغرب 23-8-1435 الشيخ علي ملا.mp3"),
      volume: 0.4,
    },
    fajr: DAWN_HARAM,
  },
  // Sheikh Surayhi when he called at Quba; the dawn by Sheikh Sunbul at the Prophet's Mosque, 2013.
  quba: {
    usual: {
      muezzin: "surayhi",
      mosque: "quba",
      url: FILES + "zied_hadj_hassen1/" + encodeURIComponent("الأذان العذب عبدالمجيد السريحي  مؤذن مسجد قباء.mp3"),
      volume: 1,
    },
    fajr: {
      muezzin: "sunbul",
      mosque: "nabawi",
      url:
        FILES +
        "31813MadinahFajrAdhanSheikhSunbul/" +
        encodeURIComponent("31-8-13 Madinah Fajr Adhan Sheikh Sunbul.mp3"),
      volume: 0.76,
    },
  },
  // Sheikh Abdulaziz bin Majed, Imam Turki mosque in Riyadh. No dawn of his is free to fetch.
  najdi: {
    usual: {
      muezzin: "majed",
      mosque: "turki",
      url: FILES + "20250501_20250501_1728/" + encodeURIComponent("أذآن الشيخ عبدالعزيز بن ماجد رحمه الله.mp3"),
      volume: 1,
    },
    fajr: DAWN_HARAM,
  },
};

export const adhanSound = (adhan: Adhan, fajr: boolean): AdhanSound | undefined =>
  adhan === "none" ? undefined : VOICES[adhan][fajr ? "fajr" : "usual"];

/** The TV may stay without Home for this long and still know when to call. */
export const PLAN_DAYS = 14;
/** Later than this it is no longer the beginning of the prayer: the TV was off, or asleep. */
export const LATE_MS = 90_000;
/** The notice alone goes by itself after this; with the adhan it stays until its end. */
export const NOTICE_MS = 20_000;

export const prayerPlan = (
  now: number,
  {
    adhan,
    alerts,
    except,
    formatTime,
    nameOf,
    prayersOf,
    words,
  }: {
    adhan: Adhan;
    alerts: Alerts;
    except: Readonly<Record<string, boolean>>;
    formatTime(at: number): string;
    /** The muezzin and his mosque in the language of the launcher. */
    nameOf(sound: AdhanSound): string;
    prayersOf(day: number): readonly { readonly at: number; readonly name: string; readonly prayer: boolean }[];
    words: PrayerPlan["words"];
  },
): PrayerPlan => {
  const planned = (fajr: boolean): PlannedSound | undefined => {
    const sound = adhanSound(adhan, fajr);
    return sound && { by: nameOf(sound), url: sound.url, volume: sound.volume };
  };
  return {
  alerts,
  except: Object.keys(except).filter((app) => except[app]),
  words,
  usual: planned(false),
  fajr: planned(true),
  moments:
    alerts === "off"
      ? []
      : ([] as PrayerMoment[]).concat(
          ...Array.from({ length: PLAN_DAYS }, (_, day) =>
            prayersOf(now + day * 86_400_000)
              .map(({ at, name, prayer }, index) => ({ at, name, prayer, fajr: index === 0, time: formatTime(at) }))
              .filter(({ at, prayer }) => prayer && at > now - LATE_MS)
              .map(({ at, fajr, name, time }) => ({ at, fajr, name, time })),
          ),
        ),
};
};

/** The prayer that begins at this moment or began just now, if it has not been called yet. */
export const dueMoment = (moments: readonly PrayerMoment[], now: number, called: number) =>
  moments.find(({ at }) => at <= now && now - at < LATE_MS && at > called);
