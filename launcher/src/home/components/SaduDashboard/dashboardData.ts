import { useEffect, useRef, useState } from "preact/hooks";

import type { SaduTeam, WeatherLocation } from "../../../contracts/preferences";

import { nextFasting } from "./fasting";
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
import { createPrayer, type PrayerPlace, RIYADH } from "./prayer";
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
/** The owner's correction of the Hijri date (settings.saduHijriShift): -1, 0 or 1 day. */
let hijriShift = 0;
const DAY_MS = 24 * 3600 * 1000;
const build = () => ({
  time: clockFormat(hours === "12", place.timezone),
  date: new Intl.DateTimeFormat(byLanguage("ar-SA-u-ca-gregory-nu-latn", "en-GB-u-ca-gregory-nu-latn"), {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: place.timezone,
  }),
  hijri: new Intl.DateTimeFormat(
    byLanguage("ar-SA-u-ca-islamic-umalqura-nu-latn", "en-GB-u-ca-islamic-umalqura-nu-latn"),
    {
      day: "numeric",
      month: byLanguage<"long" | "numeric">("long", "numeric"),
      year: "numeric",
      timeZone: place.timezone,
    },
  ),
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
  hijriDay: new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { day: "numeric", timeZone: place.timezone }),
  prayer: createPrayer(place, PRAYER_NAMES[saduLanguage()], hijriShift),
});
let formats = build();
export const setHijriShift = (next: number) => {
  if (next !== hijriShift) {
    hijriShift = next;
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
// Riyadh is the stored default (null); in English it is named in English. A chosen city keeps its stored name.
export const saduCityName = () => (place === RIYADH ? byLanguage(RIYADH.name, "Riyadh") : place.name);
export const saduZone = () => place.timezone;

const valid = (time: number | string) => Number.isFinite(new Date(time).getTime());
export const formatTime = (time: number | string) => (valid(time) ? formats.time.format(new Date(time)) : "—");
export const formatTimeParts = (time: number | string) =>
  typeof formats.time.formatToParts === "function" ? formats.time.formatToParts(new Date(time)) : [];
export const formatDate = (time: number | string) => formats.date.format(new Date(time));
// Android's WebView has no English names for the Hijri months and prints "July 1448 BC": English uses its own.
const HIJRI_MONTHS =
  "Muharram,Safar,Rabi I,Rabi II,Jumada I,Jumada II,Rajab,Shaban,Ramadan,Shawwal,Dhul Qadah,Dhul Hijjah".split(",");
export const formatHijri = (time: number | string) => {
  const date = new Date(new Date(time).getTime() + hijriShift * DAY_MS);
  if (saduLanguage() === "ar") {
    return formats.hijri.format(date);
  }
  const parts = formats.hijri.formatToParts(date);
  const part = (type: string) => parseInt(parts.find((entry) => entry.type === type)?.value ?? "", 10);
  return `${part("day")} ${HIJRI_MONTHS[part("month") - 1] ?? ""} ${part("year")} AH`;
};
/** The day of the Hijri month as a number, for the shape of the moon. */
export const hijriDay = (time: number) =>
  parseInt(formats.hijriDay.format(new Date(time + hijriShift * DAY_MS)), 10) || 15;
export const formatFullDate = (time: number | string) => formats.fullDate.format(new Date(time));
export const formatShortDate = (time: number | string) => formats.shortDate.format(new Date(time));
export const formatWeekday = (time: number | string) => formats.weekday.format(new Date(time));

export interface Weather {
  current: {
    apparent_temperature?: number;
    is_day?: number;
    relative_humidity_2m?: number;
    temperature_2m: number;
    weather_code: number;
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
  venue?: { fullName: string };
}

export interface Match {
  competitions: Competition[];
  date: string;
  id: string;
  league?: { abbreviation?: string; name?: string; slug?: string };
  status?: MatchStatus;
}

interface MatchReport {
  gameInfo?: { officials?: { displayName: string }[]; venue?: { fullName: string } };
  header?: { competitions?: Competition[] };
  rosters?: { team: { id?: string }; uniform?: Team["uniform"] }[];
}

interface DashboardData {
  /** Dust in the air now, micrograms per cubic metre. */
  dust?: number;
  hilal?: Match[];
  /** The first load failed and nothing is saved: the card says so instead of "no matches". */
  matchesFailed?: boolean;
  nassr?: Match[];
  weather?: Weather;
  weatherAt?: number;
}

const weatherUrl = () =>
  "https://api.open-meteo.com/v1/forecast?latitude=" +
  place.latitude +
  "&longitude=" +
  place.longitude +
  "&current=temperature_2m,weather_code,is_day,apparent_temperature,relative_humidity_2m,wind_speed_10m" +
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
const loadDust = async () => (await request<{ current?: { dust?: number } }>(airUrl())).current?.dust;
const espn = "https://site.api.espn.com/apis/site/v2/sports/soccer/";
const schedule = (id: number) => espn + "all/teams/" + id + "/schedule?fixture=true";
const REQUEST_TIMEOUT_MS = 10 * 1000;
const RETRY_MS = 60 * 1000;
const WEATHER_MS = 20 * 60 * 1000;
const request = async <T>(url: string, fresh = false): Promise<T> => {
  // A connection that hangs must not keep the cards waiting for good.
  // eslint-disable-next-line compat/compat -- older engines go without the timeout
  const abort = typeof AbortController === "function" ? new AbortController() : undefined;
  const timer = window.setTimeout(() => abort?.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, { cache: fresh ? "no-store" : "default", signal: abort?.signal });
    if (!response.ok) {
      throw new Error(String(response.status));
    }
    return (await response.json()) as T;
  } finally {
    window.clearTimeout(timer);
  }
};

const loadEvents = async (url: string) => (await request<{ events?: Match[] }>(url, true)).events ?? [];

export const useDashboardData = (
  visible: boolean,
  weatherEnabled: boolean,
  options: {
    city?: Readonly<WeatherLocation> | null;
    includeNassr?: boolean;
    matchesEnabled?: boolean;
    teams?: readonly SaduTeam[];
  } = {},
) => {
  const includeNassr = options.includeNassr !== false;
  const matchesEnabled = options.matchesEnabled !== false;
  const first = options.teams?.[0]?.id ?? 929;
  const second = options.teams?.[1]?.id ?? 817;
  setSaduCity(options.city ?? null);
  const placeKey = place.latitude + "," + place.longitude;
  const teamsKey = first + "," + (includeNassr ? second : "");
  // The last good answers survive a restart, so Home never opens on empty cards.
  const [data, setData] = useState<DashboardData>(() => {
    const matches = readMatches(teamsKey);
    const weather = readWeather<Weather>(placeKey, Date.now());
    return { hilal: matches?.hilal, nassr: matches?.nassr, weather: weather?.weather, weatherAt: weather?.at };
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
    const refresh = async () => {
      window.clearTimeout(timer);
      if (document.hidden || busy) {
        return;
      }
      const age = Date.now() - (readWeather<Weather>(placeKey, Date.now())?.at ?? 0);
      if (age >= 0 && age < WEATHER_MS) {
        // Coming back from an app: what is on the card is still fresh.
        timer = window.setTimeout(refresh, WEATHER_MS - age);
        return;
      }
      busy = true;
      try {
        const weather = await request<Weather>(weatherUrl());
        if (active) {
          const at = Date.now();
          saveWeather({ place: placeKey, at, weather });
          setData((current) => ({ ...current, weather, weatherAt: at }));
          // A second, tiny answer; without it the card only lacks its dust line.
          void loadDust()
            .then((dust) => active && setData((current) => ({ ...current, dust })))
            .catch(() => {});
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
      savedMatches.current = stored ?? { key: teamsKey, at: 0, hilal: [], nassr: [] };
      setData((current) => ({ ...current, hilal: stored?.hilal, nassr: stored?.nassr, matchesFailed: false }));
    }
    const refresh = async () => {
      window.clearTimeout(timer);
      const saved = savedMatches.current;
      if (document.hidden || busy || !saved) {
        return;
      }
      busy = true;
      let { at, hilal, nassr } = saved;
      let failed = false;
      const age = Date.now() - at;
      if (age < 0 || age > SCHEDULE_AGE_MS) {
        try {
          const [home, away] = await Promise.all([
            loadEvents(schedule(first)),
            includeNassr ? loadEvents(schedule(second)) : Promise.resolve<Match[]>([]),
          ]);
          at = Date.now();
          hilal = keepStarted(hilal, home, at);
          nassr = keepStarted(nassr, away, at);
        } catch {
          failed = true;
        }
      }
      const boards = await Promise.all(
        scoreboards([...hilal, ...nassr], Date.now()).map((path) => loadEvents(espn + path).catch(() => [])),
      );
      busy = false;
      if (!active) {
        return;
      }
      for (const board of boards) {
        hilal = withScores(hilal, board);
        nassr = withScores(nassr, board);
      }
      savedMatches.current = { key: teamsKey, at, hilal, nassr };
      if (at) {
        saveMatches(savedMatches.current);
        setData((current) => ({ ...current, hilal, nassr, matchesFailed: false }));
      } else {
        setData((current) => ({ ...current, matchesFailed: true }));
      }
      const wait = nextLook([...hilal, ...nassr], Date.now());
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
  }, [visible, matchesEnabled, includeNassr, first, second, teamsKey]);
  return data;
};

export const getPrayers = (now: number) => formats.prayer.day(...formats.prayer.today(now));

/** Imsak or iftar while it is Ramadan in the chosen city. */
export const fastingNow = (now: number) =>
  nextFasting(now, getPrayers(now), getPrayers(now + DAY_MS), formats.prayer.ramadan);

export const nextPrayer = (now: number) => formats.prayer.next(now);

export const previousPrayer = (now: number) => formats.prayer.previous(now);

/** Country code of the chosen city (undefined for a city without one); Riyadh is SA. */
export const saduCountry = () => place.country;

export const matchState = (match: Match) => match.competitions[0]?.status ?? match.status;

export const upcomingMatches = (events: Match[] | undefined, now: number) =>
  (events ?? [])
    .filter((event) => {
      const state = matchState(event)?.type?.state;
      // A result stays for a while after the final whistle.
      return state === "in" || Date.parse(event.date) >= now - (state === "post" ? RESULT_MS : 2 * 3600000);
    })
    .sort((first, second) => Date.parse(first.date) - Date.parse(second.date));

/** The fixtures of both teams in order, a game between the two only once. */
export const bothTeams = (first: readonly Match[], second: readonly Match[]) =>
  [...first, ...second.filter((game) => !first.some((other) => other.id === game.id))].sort(
    (one, other) => Date.parse(one.date) - Date.parse(other.date),
  );

export const matchTeams = (match: Match) => {
  const competitors = match.competitions[0]?.competitors ?? [];
  return [...competitors].sort(
    (first, second) => Number(second.homeAway === "home") - Number(first.homeAway === "home"),
  );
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
  if (entry.team.id && /^\d+$/.test(entry.team.id)) {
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
  };
  // ESPN names leagues in English already.
  return byLanguage(translated[name] ?? name, name);
};

export const useMatchReport = (match: Match | undefined) => {
  const [cachedSummary, setReport] = useState<{ id: string; data: MatchReport }>();
  const id = match?.id;
  const league = match?.league?.slug ?? match?.league?.abbreviation;
  const live = match ? matchState(match)?.type?.state === "in" : false;
  useEffect(() => {
    if (!id || !/^\d+$/.test(id) || !league || !/^[a-z0-9.]+$/.test(league)) {
      return;
    }
    let active = true;
    const update = () => {
      if (document.hidden) {
        return;
      }
      void request<MatchReport>(espn + league + "/summary?event=" + id, true)
        .then((data) => {
          if (active) {
            setReport({ id, data });
          }
        })
        .catch(() => {});
    };
    update();
    const timer = window.setInterval(update, live ? 15000 : 60000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [id, league, live]);
  return cachedSummary?.id === id ? cachedSummary?.data : undefined;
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
