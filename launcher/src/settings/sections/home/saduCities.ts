import type { WeatherLocation } from "../../../contracts/preferences";
import { normalizeSearch } from "../../../shared/text/arabicText";

// Quick picks for the Sadu city. Coordinates and zones from Open-Meteo geocoding (2026-12-13).
// Riyadh is not listed here: null in settings means Riyadh, so its prayer times stay as before.
export const saduCities: readonly WeatherLocation[] = [
  { name: "جدة", latitude: 21.49012, longitude: 39.18624, timezone: "Asia/Riyadh", country_code: "SA" },
  { name: "مكة", latitude: 21.42664, longitude: 39.82563, timezone: "Asia/Riyadh", country_code: "SA" },
  { name: "المدينة", latitude: 24.46861, longitude: 39.61417, timezone: "Asia/Riyadh", country_code: "SA" },
  { name: "الدمام", latitude: 26.43442, longitude: 50.10326, timezone: "Asia/Riyadh", country_code: "SA" },
  { name: "الخبر", latitude: 26.27944, longitude: 50.20833, timezone: "Asia/Riyadh", country_code: "SA" },
  { name: "الطائف", latitude: 21.27028, longitude: 40.41583, timezone: "Asia/Riyadh", country_code: "SA" },
  { name: "أبها", latitude: 18.21639, longitude: 42.50528, timezone: "Asia/Riyadh", country_code: "SA" },
  { name: "تبوك", latitude: 28.3998, longitude: 36.57151, timezone: "Asia/Riyadh", country_code: "SA" },
  { name: "بريدة", latitude: 26.32599, longitude: 43.97497, timezone: "Asia/Riyadh", country_code: "SA" },
  { name: "حائل", latitude: 27.52188, longitude: 41.69073, timezone: "Asia/Riyadh", country_code: "SA" },
  { name: "الكويت", latitude: 29.367, longitude: 47.97429, timezone: "Asia/Kuwait", country_code: "KW" },
  { name: "دبي", latitude: 25.07725, longitude: 55.30927, timezone: "Asia/Dubai", country_code: "AE" },
  { name: "الدوحة", latitude: 25.28545, longitude: 51.53096, timezone: "Asia/Qatar", country_code: "QA" },
  { name: "المنامة", latitude: 26.22787, longitude: 50.58565, timezone: "Asia/Bahrain", country_code: "BH" },
  { name: "مسقط", latitude: 23.58413, longitude: 58.40778, timezone: "Asia/Muscat", country_code: "OM" },
];

const RIYADH_NAMES = ["الرياض", "Riyadh"];
const ENGLISH: Record<string, string> = {
  جدة: "Jeddah",
  مكة: "Makkah Mecca",
  المدينة: "Madinah Medina",
  الدمام: "Dammam",
  الخبر: "Khobar",
  الطائف: "Taif",
  أبها: "Abha",
  تبوك: "Tabuk",
  بريدة: "Buraydah",
  حائل: "Hail",
  الكويت: "Kuwait",
  دبي: "Dubai",
  الدوحة: "Doha",
  المنامة: "Manama",
  مسقط: "Muscat",
};

/** Known cities matching the typed text (null = Riyadh), names that start with it first. */
export const suggestCities = (query: string): (WeatherLocation | null)[] => {
  const text = normalizeSearch(query);
  const score = (names: string[]) => {
    const folded = names.map(normalizeSearch);
    if (folded.some((name) => name.startsWith(text))) {
      return 0;
    }
    return folded.some((name) => name.includes(text)) ? 1 : -1;
  };
  const found: { city: WeatherLocation | null; rank: number }[] = [];
  const riyadh = score(RIYADH_NAMES);
  if (riyadh >= 0) {
    found.push({ city: null, rank: riyadh });
  }
  for (const city of saduCities) {
    const rank = score([city.name, ...(ENGLISH[city.name] ?? "").split(" ")]);
    if (rank >= 0) {
      found.push({ city, rank });
    }
  }
  return found
    .sort((first, second) => first.rank - second.rank)
    .slice(0, 6)
    .map((entry) => entry.city);
};
