import { useEffect, useRef, useState } from "preact/hooks";

import type { SaduTeam, WeatherLocation } from "../../../contracts/preferences";
import { calmAt } from "../../../shared/nightCalm";

import { isMatch, isWeather } from "./answers";
import { nextFasting } from "./fasting";
import { hijriOn, loadSavedHijri, refreshHijri, setHijriRule } from "./hijri";
import { loadJson } from "./loadJson";
import {
  keepStarted,
  nextLook,
  readMatches,
  readWeather,
  RESULT_MS,
  type SavedMatches,
  saveMatches,
  saveWeather,
  SCHEDULE_AGE_MS,
  scoreboards,
  withScores,
} from "./matchFeed";
import { teamName } from "./names";
import { createPrayer, localDay, type PrayerPlace, RIYADH, zoneOffset } from "./prayer";
import { byLanguage, PRAYER_NAMES, saduLanguage, type SaduTextLanguage, setSaduTextLanguage } from "./saduLanguage";

type Place = PrayerPlace & { readonly name: string };
let place: Place = RIYADH;
let hours: "12" | "24" = "12";
const clockFormat = (hour12: boolean, zone: string) =>
  new Intl.DateTimeFormat(byLanguage("ar-SA-u-nu-latn", "en-US-u-nu-latn"), {
    hour: hour12 ? "numeric" : "2-digit",
    minute: "2-digit",
    timeZone: zone,
    // hour12 overrides hourCycle, so 24-hour mode sets only h23: midnight stays 00 (hour12: false may print 24).
    ...(hour12 ? { hour12 } : { hourCycle: "h23" }),
  });
const DAY_MS = 24 * 3600 * 1000;
const build = () => ({
  time: clockFormat(hours === "12", place.timezone),
  date: new Intl.DateTimeFormat(byLanguage("ar-SA-u-ca-gregory-nu-latn", "en-GB-u-ca-gregory-nu-latn"), {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: place.timezone,
  }),
  fullDate: new Intl.DateTimeFormat(byLanguage("ar-SA-u-ca-gregory-nu-latn", "en-GB-u-ca-gregory-nu-latn"), {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: place.timezone,
  }),
  shortDate: new Intl.DateTimeFormat(byLanguage("ar-SA-u-ca-gregory-nu-latn", "en-GB-u-ca-gregory-nu-latn"), {
    day: "2-digit",
    month: "2-digit",
    timeZone: place.timezone,
  }),
  weekday: new Intl.DateTimeFormat(byLanguage("ar-SA", "en-GB"), { weekday: "long", timeZone: place.timezone }),
  prayer: createPrayer(place, PRAYER_NAMES[saduLanguage()]),
});
loadSavedHijri();
let formats = build();
/** The owner's correction of the Hijri date (settings.saduHijriShift): -1, 0 or 1 day. */
let hijriShift = 0;
export const setHijriShift = (next: number) => {
  if (next !== hijriShift) {
    hijriShift = next;
    setHijriRule({ shift: next });
    formats = build();
  }
};
// The owner's 12/24 h choice (settings.timeFormat) applies to every Sadu time: clock, prayers and kickoffs.
export const setClockHours = (next: "12" | "24") => {
  if (next !== hours) {
    hours = next;
    formats = build();
  }
};
// Arabic or English cards: dates, prayer names and the other Sadu data words.
export const setSaduLanguage = (next: SaduTextLanguage) => {
  if (next !== saduLanguage()) {
    setSaduTextLanguage(next);
    formats = build();
  }
};
// The owner's city (settings.saduCity, null = Riyadh) sets prayers, weather and the zone of every Sadu time.
export const setSaduCity = (city: Readonly<WeatherLocation> | null) => {
  const next: Place = city
    ? {
        name: city.name,
        latitude: city.latitude,
        longitude: city.longitude,
        timezone: city.timezone || RIYADH.timezone,
        country: city.country_code,
      }
    : RIYADH;
  if (
    next.latitude !== place.latitude ||
    next.longitude !== place.longitude ||
    next.timezone !== place.timezone ||
    next.name !== place.name
  ) {
    place = next;
    try {
      formats = build();
    } catch (error) {
      // A stored zone this engine does not know: keep the city but use Riyadh time rather than failing.
      console.warn("Unknown time zone", next.timezone, error);
      place = { ...next, timezone: RIYADH.timezone };
      formats = build();
    }
  }
};
// Riyadh is the stored default (null). The listed cities are stored in Arabic; one found by search keeps its name.
const CITIES_IN_ENGLISH: Readonly<Record<string, string>> = {
  جدة: "Jeddah",
  مكة: "Makkah",
  المدينة: "Madinah",
  الدمام: "Dammam",
  الخبر: "Khobar",
  الطائف: "Taif",
  أبها: "Abha",
  تبوك: "Tabuk",
  بريدة: "Buraydah",
  حائل: "Hail",
  الكويت: "Kuwait City",
  دبي: "Dubai",
  الدوحة: "Doha",
  المنامة: "Manama",
  مسقط: "Muscat",
};
/** One of the listed cities in the language he reads. */
export const cityIn = (language: string, name: string) =>
  language === "ar" ? name : (CITIES_IN_ENGLISH[name] ?? name);
export const saduCityName = () =>
  place === RIYADH
    ? byLanguage(RIYADH.name, "Riyadh")
    : byLanguage(place.name, CITIES_IN_ENGLISH[place.name] ?? place.name);
export const saduZone = () => place.timezone;
/** Another one as soon as the city, the language or the hours change: what was worked out before is then old. */
export const clockEdition = (): object => formats;

const valid = (time: number | string) => Number.isFinite(new Date(time).getTime());
export const formatTime = (time: number | string) => (valid(time) ? formats.time.format(new Date(time)) : "—");
export const formatTimeParts = (time: number | string) =>
  typeof formats.time.formatToParts === "function" ? formats.time.formatToParts(new Date(time)) : [];
export const formatDate = (time: number | string) => (valid(time) ? formats.date.format(new Date(time)) : "—");
// Own names: a month the court moved has days no engine's calendar knows, and Android's WebView has none in English.
const HIJRI_MONTHS = {
  ar: "محرم,صفر,ربيع الأول,ربيع الآخر,جمادى الأولى,جمادى الآخرة,رجب,شعبان,رمضان,شوال,ذو القعدة,ذو الحجة".split(","),
  en: "Muharram,Safar,Rabi I,Rabi II,Jumada I,Jumada II,Rajab,Shaban,Ramadan,Shawwal,Dhul Qadah,Dhul Hijjah".split(","),
};
const hijriAt = (time: number | string) => hijriOn(localDay(new Date(time).getTime(), place.timezone));
export const formatHijri = (time: number | string) => {
  const { day, month, year } = hijriAt(time);
  return `${day} ${HIJRI_MONTHS[saduLanguage()][month - 1] ?? ""} ${year} ${byLanguage("هـ", "AH")}`;
};
/** The day of the Hijri month as a number, for the shape of the moon. */
export const hijriDay = (time: number) => hijriAt(time).day || 15;

const HIJRI_LOOK_MS = 60 * 60 * 1000;
/** Follows the Saudi court's announcements while Home is on screen (hijri.ts asks only round the first of a month). */
export const useSaudiHijri = (visible: boolean) => {
  const [, changed] = useState(0);
  useEffect(() => {
    if (!visible) {
      return;
    }
    let active = true;
    const look = () =>
      void refreshHijri()
        .then((moved) => {
          if (moved) {
            formats = build();
            if (active) {
              changed((count) => count + 1);
            }
          }
        })
        .catch(() => {});
    look();
    const timer = window.setInterval(look, HIJRI_LOOK_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [visible]);
};
export const formatFullDate = (time: number | string) => formats.fullDate.format(new Date(time));
export const formatShortDate = (time: number | string) =>
  valid(time) ? formats.shortDate.format(new Date(time)) : "—";
export const formatWeekday = (time: number | string) => formats.weekday.format(new Date(time));

export interface Weather {
  current: {
    apparent_temperature?: number;
    is_day?: number;
    relative_humidity_2m?: number;
    temperature_2m: number;
    weather_code: number;
    /** km/h; the dust line needs it. */
    wind_gusts_10m?: number;
    wind_speed_10m?: number;
  };
  daily?: {
    precipitation_probability_max?: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    time?: string[];
    weather_code?: number[];
  };
  hourly: {
    precipitation_probability?: number[];
    temperature_2m: number[];
    time: string[];
    weather_code?: number[];
  };
  utc_offset_seconds?: number;
}

export interface Team {
  homeAway?: "home" | "away";
  score?: number | string | { displayValue?: string; value?: number };
  shootoutScore?: number;
  team: { color?: string; displayName: string; id?: string; logo?: string };
  uniform?: { alternateColor?: string; color?: string };
}

interface MatchStatus {
  displayClock?: string;
  type?: { name?: string; state?: string };
}

interface Competition {
  competitors: Team[];
  status?: MatchStatus;
  /** False while nobody has set the hour: the date then carries a placeholder. */
  timeValid?: boolean;
  venue?: { fullName: string };
}

export interface Match {
  competitions: Competition[];
  date: string;
  id: string;
  league?: { abbreviation?: string; name?: string; slug?: string };
  status?: MatchStatus;
}

interface DashboardData {
  /** Dust in the air now, micrograms per cubic metre. */
  dust?: number;
  /** The fixtures of each chosen team, in the owner's order. */
  fixtures?: Match[][];
  /** The first load failed and nothing is saved: the card says so instead of "no matches". */
  matchesFailed?: boolean;
  /** Teams whose file has not come yet, by their place: nothing is known of them, which is not "no matches". */
  unknown?: readonly boolean[];
  weather?: Weather;
  weatherAt?: number;
}

const weatherUrl = () =>
  "https://api.open-meteo.com/v1/forecast?latitude=" +
  place.latitude +
  "&longitude=" +
  place.longitude +
  "&current=temperature_2m,weather_code,is_day,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_gusts_10m" +
  "&hourly=temperature_2m,weather_code,precipitation_probability" +
  "&daily=temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max&timezone=" +
  encodeURIComponent(place.timezone) +
  "&forecast_days=7";
const airUrl = () =>
  "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=" +
  place.latitude +
  "&longitude=" +
  place.longitude +
  "&current=dust";
/** 0 where the service knows nothing of the air: known, and nothing to say. */
const loadDust = async () => Number((await loadJson<{ current?: { dust?: number } }>(airUrl())).current?.dust) || 0;
export { loadJson } from "./loadJson";
export const ESPN = "https://site.api.espn.com/apis/site/v2/sports/soccer/";
const schedule = (id: string) => ESPN + "all/teams/" + id + "/schedule?fixture=true";
const RETRY_MS = 60 * 1000;
const WEATHER_MS = 20 * 60 * 1000;

const loadEvents = async (url: string) =>
  ((await loadJson<{ events?: unknown[] }>(url, true)).events ?? []).filter(isMatch);

export const useDashboardData = (
  visible: boolean,
  weatherEnabled: boolean,
  options: {
    /** The idle screen of an Android TV asks on behalf of a page that is hidden under it. */
    behindIdle?: boolean;
    city?: Readonly<WeatherLocation> | null;
    matchesEnabled?: boolean;
    teams?: readonly SaduTeam[];
  } = {},
) => {
  const matchesEnabled = options.matchesEnabled !== false;
  const behindIdle = useRef(false);
  behindIdle.current = options.behindIdle === true;
  const unseen = () => document.hidden && !behindIdle.current;
  const teamsKey = (options.teams?.length ? options.teams.map((team) => team.id) : [929, 817]).join(",");
  setSaduCity(options.city ?? null);
  const placeKey = place.latitude + "," + place.longitude;
  // The last good answers survive a restart, so Home never opens on empty cards.
  const [data, setData] = useState<DashboardData>(() => {
    const matches = readMatches(teamsKey);
    const weather = readWeather<Weather>(placeKey, Date.now());
    return {
      fixtures: matches?.fixtures,
      unknown: matches?.unknown,
      weather: weather?.weather,
      weatherAt: weather?.at,
      dust: weather?.dust,
    };
  });
  const savedMatches = useRef<SavedMatches>();
  const savedPlace = useRef(placeKey);

  useEffect(() => {
    if (!visible || !weatherEnabled) {
      return;
    }
    let active = true;
    let timer = 0;
    let busy = false;
    if (savedPlace.current !== placeKey) {
      savedPlace.current = placeKey;
      setData((current) => ({ ...current, weather: undefined, weatherAt: undefined, dust: undefined }));
    }
    // A second, tiny answer, kept with the weather: a Home that starts again still knows of the dust. Without it the
    // card only lacks its dust line.
    const lookAtDust = () =>
      void loadDust()
        .then((dust) => {
          const kept = readWeather<Weather>(placeKey, Date.now());
          if (kept) {
            saveWeather({ ...kept, dust });
          }
          if (active) {
            setData((current) => ({ ...current, dust }));
          }
        })
        .catch(() => {});
    const refresh = async () => {
      window.clearTimeout(timer);
      if (unseen() || busy) {
        return;
      }
      const kept = readWeather<Weather>(placeKey, Date.now());
      const age = Date.now() - (kept?.at ?? 0);
      if (age >= 0 && age < WEATHER_MS) {
        if (kept?.dust === undefined) {
          lookAtDust();
        }
        // Coming back from an app: what is on the card is still fresh.
        timer = window.setTimeout(refresh, WEATHER_MS - age);
        return;
      }
      busy = true;
      try {
        const weather = await loadJson<Weather>(weatherUrl());
        if (!isWeather(weather)) {
          throw new Error("Odd weather answer");
        }
        if (active) {
          const at = Date.now();
          saveWeather({ place: placeKey, at, weather });
          setData((current) => ({ ...current, weather, weatherAt: at }));
          lookAtDust();
          timer = window.setTimeout(refresh, WEATHER_MS);
        }
      } catch {
        // No network yet (router still starting, cable out): try again soon, in case the TV does not report it.
        if (active) {
          timer = window.setTimeout(refresh, RETRY_MS);
        }
      } finally {
        busy = false;
      }
    };
    const now = () => void refresh();
    now();
    window.addEventListener("online", now);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener("online", now);
    };
  }, [visible, weatherEnabled, placeKey]);

  useEffect(() => {
    if (!visible || !matchesEnabled) {
      return;
    }
    let active = true;
    let timer = 0;
    let busy = false;
    if (savedMatches.current?.key !== teamsKey) {
      // Another team was chosen: never show the previous team's fixtures while the new ones load.
      const stored = readMatches(teamsKey);
      savedMatches.current = stored ?? { key: teamsKey, at: 0, fixtures: teamsKey.split(",").map(() => []) };
      setData((current) => ({
        ...current,
        fixtures: stored?.fixtures,
        unknown: stored?.unknown,
        matchesFailed: false,
      }));
    }
    const refresh = async () => {
      window.clearTimeout(timer);
      const saved = savedMatches.current;
      if (unseen() || busy || !saved) {
        return;
      }
      busy = true;
      let { at, fixtures, unknown } = saved;
      let failed = false;
      const age = Date.now() - at;
      if (age < 0 || age > SCHEDULE_AGE_MS) {
        // One team's file may fail: the others are shown, and all are asked for again in a minute.
        const next = await Promise.all(
          teamsKey.split(",").map((id) => loadEvents(schedule(id)).catch(() => undefined)),
        );
        failed = next.some((events) => !events);
        if (next.some(Boolean)) {
          const now = Date.now();
          fixtures = next.map((events, slot) =>
            events ? keepStarted(fixtures[slot] ?? [], events, now) : (fixtures[slot] ?? []),
          );
          at = failed ? now - SCHEDULE_AGE_MS : now;
          unknown = next.map((events, slot) => !events && !fixtures[slot]?.length);
        }
      }
      const boards = await Promise.all(
        scoreboards(mergedMatches(fixtures), Date.now()).map((path) => loadEvents(ESPN + path).catch(() => [])),
      );
      busy = false;
      if (!active) {
        return;
      }
      for (const board of boards) {
        fixtures = fixtures.map((events) => withScores(events, board));
      }
      savedMatches.current = { key: teamsKey, at, fixtures, unknown };
      if (at) {
        saveMatches(savedMatches.current);
        setData((current) => ({ ...current, fixtures, matchesFailed: false, unknown }));
      } else {
        setData((current) => ({ ...current, matchesFailed: true }));
      }
      const wait = nextLook(mergedMatches(fixtures), Date.now());
      timer = window.setTimeout(refresh, failed ? Math.min(wait, RETRY_MS) : wait);
    };
    const now = () => void refresh();
    now();
    window.addEventListener("online", now);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener("online", now);
    };
  }, [visible, matchesEnabled, teamsKey]);
  return data;
};

export const getPrayers = (now: number) => formats.prayer.day(...formats.prayer.today(now));

/** The quiet hours of the night in the chosen city. */
export const calmNow = (now: number) => {
  const zone = saduZone();
  return calmAt(
    now,
    (at) => {
      const utc = localDay(at, zone) * DAY_MS;
      return utc - zoneOffset(zone, utc);
    },
    (at) => getPrayers(at)[0].at,
  );
};

/** Imsak or iftar while it is Ramadan in the chosen city. */
export const fastingNow = (now: number) =>
  nextFasting(now, getPrayers(now), getPrayers(now + DAY_MS), formats.prayer.ramadan);

export const nextPrayer = (now: number) => formats.prayer.next(now);

export const previousPrayer = (now: number) => formats.prayer.previous(now);

/** Country code of the chosen city (undefined for a city without one); Riyadh is SA. */
export const saduCountry = () => place.country;

export const matchState = (match: Match) => match.competitions[0]?.status ?? match.status;

/** What became of a game that is not played to its end; ESPN files these with the finished ones. */
export const calledOff = (match: Match | undefined) => {
  const name = (match && matchState(match)?.type?.name) ?? "";
  if (/POSTPONED/.test(name)) {
    return "postponed";
  }
  if (/CANCEL/.test(name)) {
    return "cancelled";
  }
  return /ABANDONED|SUSPENDED/.test(name) ? "abandoned" : undefined;
};

/** False while nobody has set the hour of a coming game. */
export const timeKnown = (match: Match) => match.competitions[0]?.timeValid !== false;

export const upcomingMatches = (events: Match[] | undefined, now: number) =>
  (events ?? [])
    .filter((event) => {
      const state = matchState(event)?.type?.state;
      // A result stays for a while after the final whistle. A game "on" for longer than any game lasts is an old
      // answer: the network has been away since.
      return Date.parse(event.date) >= now - (state === "post" || state === "in" ? RESULT_MS : 2 * 3600000);
    })
    .sort((first, second) => Date.parse(first.date) - Date.parse(second.date));

/** The fixtures of all teams in order, a game between two of them only once. */
export const mergedMatches = (fixtures: readonly (readonly Match[])[]) =>
  fixtures
    .reduce<Match[]>((all, games) => all.concat(games.filter((game) => !all.some((other) => other.id === game.id))), [])
    .sort((one, other) => Date.parse(one.date) - Date.parse(other.date));

export const matchTeams = (match: Match) => {
  const competitors = match.competitions[0]?.competitors ?? [];
  return [...competitors].sort(
    (first, second) => Number(second.homeAway === "home") - Number(first.homeAway === "home"),
  );
};

/** Both sides' penalties, when they decided the game. */
export const penaltiesOf = (teams: readonly Team[]) => {
  const [one, other] = teams.map((team) => team.shootoutScore);
  return one === undefined || other === undefined ? undefined : ([one, other] as const);
};

export const displayScore = (entry: Team) => {
  if (typeof entry.score !== "object") {
    return entry.score ?? "—";
  }
  return entry.score.displayValue ?? entry.score.value ?? "—";
};

export const matchName = (match: Match) =>
  matchTeams(match)
    .map((entry) => teamName(entry.team.displayName, entry.team.id))
    .join(" · ") || byLanguage("المباراة", "Match");

export const teamLogo = (entry: Team) => {
  if (entry.team.logo?.startsWith("https://")) {
    return entry.team.logo;
  }
  // An empty logo means ESPN has none: its usual address would be a broken picture.
  if (entry.team.logo !== "" && entry.team.id && /^\d+$/.test(entry.team.id)) {
    return "https://a.espncdn.com/i/teamlogos/soccer/500/" + entry.team.id + ".png";
  }
  return undefined;
};

export const matchLeague = (match: Match) => {
  const name = match.league?.name ?? "";
  const translated: Record<string, string> = {
    "Saudi Pro League": "دوري روشن السعودي",
    "Saudi King's Cup": "كأس خادم الحرمين الشريفين",
    "AFC Champions League Elite": "دوري أبطال آسيا للنخبة",
    "AFC Champions League Two": "دوري أبطال آسيا 2",
    "Saudi Super Cup": "كأس السوبر السعودي",
    "English Premier League": "الدوري الإنجليزي الممتاز",
    "English FA Cup": "كأس الاتحاد الإنجليزي",
    "English Carabao Cup": "كأس الرابطة الإنجليزية",
    "English FA Community Shield": "درع المجتمع الإنجليزي",
    "Spanish LALIGA": "الدوري الإسباني",
    "Spanish Copa del Rey": "كأس ملك إسبانيا",
    "Spanish Supercopa": "كأس السوبر الإسباني",
    "Italian Serie A": "الدوري الإيطالي",
    "Coppa Italia": "كأس إيطاليا",
    "German Bundesliga": "الدوري الألماني",
    "French Ligue 1": "الدوري الفرنسي",
    "Coupe de France": "كأس فرنسا",
    "French Trophee des Champions": "كأس الأبطال الفرنسي",
    "Portuguese Primeira Liga": "الدوري البرتغالي",
    "Taca de Portugal": "كأس البرتغال",
    "Dutch Eredivisie": "الدوري الهولندي",
    "Turkish Super Lig": "الدوري التركي",
    "UEFA Champions League": "دوري أبطال أوروبا",
    "UEFA Europa League": "الدوري الأوروبي",
    "UEFA Conference League": "دوري المؤتمر الأوروبي",
    "UEFA Super Cup": "كأس السوبر الأوروبي",
    "FIFA Intercontinental Cup": "كأس القارات للأندية",
    "Club Friendly": "مباراة ودية",
    "International Friendly": "مباراة ودية دولية",
    "FIFA World Cup": "كأس العالم",
    "FIFA Club World Cup": "كأس العالم للأندية",
    "FIFA World Cup Qualifying - AFC": "تصفيات كأس العالم · آسيا",
    "FIFA World Cup Qualifying - UEFA": "تصفيات كأس العالم · أوروبا",
    "FIFA World Cup Qualifying - CAF": "تصفيات كأس العالم · أفريقيا",
    "FIFA World Cup Qualifying - CONMEBOL": "تصفيات كأس العالم · أمريكا الجنوبية",
    "FIFA World Cup Qualifying - Concacaf": "تصفيات كأس العالم · الكونكاكاف",
    "AFC Asian Cup": "كأس آسيا",
    "Arabian Gulf Cup": "كأس الخليج العربي",
    "Africa Cup of Nations": "كأس أمم أفريقيا",
    "UEFA European Championship": "كأس أمم أوروبا",
    "UEFA Nations League": "دوري الأمم الأوروبية",
    "Copa América": "كوبا أمريكا",
    "Concacaf Gold Cup": "الكأس الذهبية",
  };
  // ESPN names leagues in English already.
  return byLanguage(translated[name] ?? name, name);
};

export const nextHours = (weather: Weather, now: number) =>
  weather.hourly.time
    .map((value, index) => ({
      at: Date.parse(value + "Z") - (weather.utc_offset_seconds ?? 3 * 3600) * 1000,
      localHour: Number(value.slice(11, 13)),
      code: weather.hourly.weather_code?.[index],
      rain: weather.hourly.precipitation_probability?.[index],
      temperature: weather.hourly.temperature_2m[index],
    }))
    .filter((entry) => entry.at >= now && Number.isFinite(entry.temperature))
    .slice(0, 8);
