import { useEffect, useRef, useState } from "preact/hooks";

import type { SaduTeam, WeatherLocation } from "../../../contracts/preferences";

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
      month: "long",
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
  prayer: createPrayer(place, PRAYER_NAMES[saduLanguage()]),
});
let formats = build();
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
export const formatHijri = (time: number | string) => formats.hijri.format(new Date(time));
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
  hilal?: Match[];
  nassr?: Match[];
  weather?: Weather;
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
const espn = "https://site.api.espn.com/apis/site/v2/sports/soccer/";
const schedule = (id: number) => espn + "all/teams/" + id + "/schedule?fixture=true";
const request = async <T>(url: string, fresh = false): Promise<T> => {
  const response = await fetch(url, fresh ? { cache: "no-store" } : undefined);
  if (!response.ok) {
    throw new Error(String(response.status));
  }
  return response.json() as Promise<T>;
};

const loadMatches = async (id: number) => (await request<{ events?: Match[] }>(schedule(id), true)).events ?? [];

export const useDashboardData = (
  visible: boolean,
  weatherEnabled: boolean,
  options: { includeNassr?: boolean; teams?: readonly SaduTeam[]; city?: Readonly<WeatherLocation> | null } = {},
) => {
  const includeNassr = options.includeNassr !== false;
  const first = options.teams?.[0]?.id ?? 929;
  const second = options.teams?.[1]?.id ?? 817;
  setSaduCity(options.city ?? null);
  const placeKey = place.latitude + "," + place.longitude;
  const [data, setData] = useState<DashboardData>({});
  const savedMatches = useRef<{ key: string; hilal: Match[]; nassr: Match[] }>({ key: "", hilal: [], nassr: [] });
  const savedPlace = useRef(placeKey);
  useEffect(() => {
    if (!visible) {
      return;
    }
    let active = true;
    let timer = 0;
    let weatherRetry = 0;
    let matchesBusy = false;
    const teamsKey = first + "," + second;
    if (savedMatches.current.key !== teamsKey) {
      // Another team was chosen: never show the previous team's fixtures while the new ones load.
      savedMatches.current = { key: teamsKey, hilal: [], nassr: [] };
      setData((current) => ({ ...current, hilal: undefined, nassr: undefined }));
    }
    if (savedPlace.current !== placeKey) {
      savedPlace.current = placeKey;
      setData((current) => ({ ...current, weather: undefined }));
    }
    let hilal = savedMatches.current.hilal;
    let nassr = savedMatches.current.nassr;
    const refreshWeather = () => {
      if (!weatherEnabled || document.hidden) {
        return;
      }
      window.clearTimeout(weatherRetry);
      void request<Weather>(weatherUrl())
        .then((weather) => {
          if (active) {
            setData((current) => ({ ...current, weather }));
          }
        })
        .catch(() => {
          // No network yet (router still starting, cable out): try again in a minute, not at the next 20-minute
          // refresh, in case the TV does not report the connection coming back.
          if (active) {
            weatherRetry = window.setTimeout(refreshWeather, 60000);
          }
        });
    };
    const refreshMatches = () => {
      if (document.hidden) {
        timer = window.setTimeout(refreshMatches, 30000);
        return;
      }
      matchesBusy = true;
      void Promise.all([
        loadMatches(first).catch(() => hilal),
        includeNassr ? loadMatches(second).catch(() => nassr) : Promise.resolve([]),
      ]).then(([home, away]) => {
        matchesBusy = false;
        if (!active) {
          return;
        }
        hilal = home;
        nassr = away;
        savedMatches.current = { key: teamsKey, hilal, nassr };
        setData((current) => ({ ...current, hilal, nassr }));
        const now = Date.now();
        const events = [...hilal, ...nassr];
        const live = events.some((match) => matchState(match)?.type?.state === "in");
        const near = events.some((match) => Math.abs(Date.parse(match.date) - now) < 30 * 60 * 1000);
        let delay = 5 * 60 * 1000;
        if (includeNassr && near) {
          delay = 60000;
        }
        if (includeNassr && live) {
          delay = 15000;
        }
        timer = window.setTimeout(refreshMatches, delay);
      });
    };
    // The moment the TV is back online (wired or Wi-Fi), fetch both again instead of waiting for the next round.
    const reconnect = () => {
      refreshWeather();
      // A fetch already on its way schedules the next round itself: starting another would run two rounds.
      if (!matchesBusy) {
        window.clearTimeout(timer);
        refreshMatches();
      }
    };
    refreshWeather();
    refreshMatches();
    const weatherTimer = window.setInterval(refreshWeather, 20 * 60 * 1000);
    window.addEventListener("online", reconnect);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.clearTimeout(weatherRetry);
      window.clearInterval(weatherTimer);
      window.removeEventListener("online", reconnect);
    };
  }, [visible, weatherEnabled, includeNassr, first, second, placeKey]);
  return data;
};

export const getPrayers = (now: number) => formats.prayer.day(...formats.prayer.today(now));

export const nextPrayer = (now: number) => formats.prayer.next(now);

export const previousPrayer = (now: number) => formats.prayer.previous(now);

/** Country code of the chosen city (undefined for a city without one); Riyadh is SA. */
export const saduCountry = () => place.country;

export const matchState = (match: Match) => match.competitions[0]?.status ?? match.status;

export const upcomingMatches = (events: Match[] | undefined, now: number) =>
  (events ?? [])
    .filter((event) => {
      const state = matchState(event)?.type?.state;
      return state === "in" || (state !== "post" && Date.parse(event.date) >= now - 2 * 3600000);
    })
    .sort((first, second) => Date.parse(first.date) - Date.parse(second.date));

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
