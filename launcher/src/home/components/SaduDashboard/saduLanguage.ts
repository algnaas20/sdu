/**
 * The language of the Sadu cards' own data (prayer and team names, dates, weather words). Set by the
 * dashboard from the launcher language and by the idle app from Home's choices; Arabic until then.
 */
export type SaduTextLanguage = "ar" | "en";

let current: SaduTextLanguage = "ar";

export const saduLanguage = () => current;
export const setSaduTextLanguage = (next: SaduTextLanguage) => {
  current = next;
};

/** Picks the Arabic or English form of a word for the current language. */
export const byLanguage = <T>(arabic: T, english: T): T => (current === "en" ? english : arabic);

export const PRAYER_NAMES = {
  ar: ["الفجر", "الشروق", "الظهر", "العصر", "المغرب", "العشاء"],
  en: ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"],
} as const;

// The published calculation used for the city's country (see prayerMethod in prayer.ts).
const SHARED_METHODS = { ar: "أم القرى", en: "Umm al-Qura" };
const NORTH_AMERICA = { ar: "الجمعية الإسلامية لأمريكا الشمالية", en: "Islamic Society of North America" };
export const METHOD_NAMES: Record<string, { ar: string; en: string }> = {
  SA: SHARED_METHODS,
  BH: SHARED_METHODS,
  OM: SHARED_METHODS,
  YE: SHARED_METHODS,
  QA: { ar: "وزارة الأوقاف القطرية", en: "Qatar Ministry of Awqaf" },
  KW: { ar: "وزارة الأوقاف الكويتية", en: "Kuwait Ministry of Awqaf" },
  AE: { ar: "الهيئة العامة للشؤون الإسلامية بالإمارات", en: "UAE General Authority of Islamic Affairs" },
  EG: { ar: "الهيئة المصرية العامة للمساحة", en: "Egyptian General Authority of Survey" },
  JO: { ar: "وزارة الأوقاف الأردنية", en: "Jordan Ministry of Awqaf" },
  US: NORTH_AMERICA,
  CA: NORTH_AMERICA,
};
export const DEFAULT_METHOD = { ar: "رابطة العالم الإسلامي", en: "Muslim World League" };

export const WEATHER_WORDS = {
  pending: { ar: "بانتظار البيانات", en: "Waiting for data" },
  clear: { ar: "صحو", en: "Clear" },
  cloudy: { ar: "غائم", en: "Cloudy" },
  fog: { ar: "ضباب", en: "Fog" },
  storm: { ar: "عواصف رعدية", en: "Thunderstorms" },
  snow: { ar: "ثلوج", en: "Snow" },
  rain: { ar: "أمطار", en: "Rain" },
};

/** Words the idle screen shares with Home; it has no translation catalogue of its own. */
export const startsIn = (minutes: number) => byLanguage(`تبدأ بعد ${minutes} د`, `Starts in ${minutes} min`);
export const IDLE_WORDS = {
  ended: { ar: "انتهت", en: "Full time" },
  halfTime: { ar: "بين الشوطين", en: "Half time" },
  live: { ar: "مباشر", en: "Live" },
  postponed: { ar: "مؤجلة", en: "Postponed" },
  cancelled: { ar: "ملغية", en: "Cancelled" },
  abandoned: { ar: "توقفت", en: "Abandoned" },
  shootout: { ar: "ركلات الترجيح", en: "Penalties" },
  toIftar: { ar: "الإفطار", en: "Iftar" },
  toImsak: { ar: "الإمساك", en: "Imsak" },
} as const;
