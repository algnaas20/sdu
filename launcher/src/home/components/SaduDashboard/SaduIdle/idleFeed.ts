import {
  calledOff,
  calmNow,
  displayScore,
  fastingNow,
  formatFullDate,
  formatHijri,
  formatShortDate,
  formatTime,
  formatWeekday,
  getPrayers,
  hijriDay,
  type Match,
  matchState,
  matchTeams,
  penaltiesOf,
  saduZone,
  timeKnown,
  upcomingMatches,
  type Weather,
} from "../dashboardData";
import { RESULT_MS } from "../matchFeed";
import { teamName } from "../names";
import { localDay, zoneOffset } from "../prayer";
import { IDLE_WORDS, saduLanguage } from "../saduLanguage";
import { describeWeather } from "../WeatherIcon";

/**
 * The idle card in words, for a TV that draws it without a page (Android: IdleFeed.java, IdleCard.java). Everything
 * carries the time it is true for and reaches some days ahead, so the card stays right with nobody to ask.
 */
const HOUR_MS = 3600 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** The card may lie over other apps for days before Home is looked at again. */
const DAYS_AHEAD = 8;
const HOURS_AHEAD = 24;
const GAMES = 3;
/** A minute of play is news for this long. */
const LIVE_MS = 3 * 60 * 1000;

const skyOf = (code: number | undefined, day: boolean) => {
  if (code === undefined || (code > 1 && code <= 3)) {
    return "cloud";
  }
  if (code <= 1) {
    return day ? "sun" : "moon";
  }
  if (code <= 48) {
    return "fog";
  }
  return code >= 95 ? "storm" : "rain";
};

const weatherLines = (weather: Weather, at: number, now: number) => {
  const offset = (weather.utc_offset_seconds ?? 3 * 3600) * 1000;
  const line = (temperature: number, code: number | undefined, day: boolean, until: number) => ({
    until,
    temp: Math.round(temperature) + "°",
    text: describeWeather(code),
    icon: skyOf(code, day),
  });
  const { current, hourly } = weather;
  return [
    line(current.temperature_2m, current.weather_code, current.is_day !== 0, at + HOUR_MS),
    // The forecast carries the card through the night.
    ...hourly.time
      .map((value, index) => {
        const hour = Number(value.slice(11, 13));
        const until = Date.parse(value + "Z") - offset + HOUR_MS;
        return line(hourly.temperature_2m[index], hourly.weather_code?.[index], hour >= 6 && hour < 18, until);
      })
      .filter(({ temp, until }) => temp !== "NaN°" && until > Math.max(now, at + HOUR_MS))
      .slice(0, HOURS_AHEAD),
  ];
};

const calmHours = (now: number) => {
  const end = now + DAYS_AHEAD * DAY_MS;
  const hours: { calm: boolean; until: number }[] = [];
  for (let at = now; at < end; at = hours[hours.length - 1].until + 1) {
    hours.push(calmNow(at));
  }
  return hours;
};

const gameLines = (match: Match, now: number) => {
  const teams = matchTeams(match);
  const [home, away] = teams.map(({ team }) => teamName(team.displayName, team.id));
  const status = matchState(match);
  const language = saduLanguage();
  const off = calledOff(match);
  const kickoff = Date.parse(match.date);
  const sides = { home, away: away ?? "" };
  const result = { ...sides, score: teams.map(displayScore).join(" – ") };
  if (off) {
    return [{ ...sides, score: "", when: IDLE_WORDS[off][language], live: false, until: kickoff + RESULT_MS }];
  }
  if (status?.type?.state === "in") {
    const minute = status.type.name === "STATUS_HALFTIME" ? IDLE_WORDS.halfTime[language] : status.displayClock;
    return [{ ...result, when: minute || IDLE_WORDS.live[language], live: true, until: now + LIVE_MS }];
  }
  if (status?.type?.state === "post") {
    const penalties = penaltiesOf(teams);
    const when = penalties ? IDLE_WORDS.shootout[language] + " " + penalties.join(" – ") : IDLE_WORDS.ended[language];
    return [{ ...result, when, live: false, until: kickoff + RESULT_MS }];
  }
  const day = kickoff - now < 7 * DAY_MS ? formatWeekday(kickoff) : formatShortDate(kickoff);
  const hour = timeKnown(match) ? formatTime(kickoff) : "";
  return [
    { ...sides, score: "", when: [day, hour].filter(Boolean).join(" · "), live: false, until: kickoff - DAY_MS },
    // Near kick-off somebody has to look again for the score: `live` asks for that.
    { ...sides, score: "", when: hour || day, live: kickoff - now < HOUR_MS, until: kickoff + 2 * 60 * 1000 },
  ];
};

export interface IdleFeedInput {
  /** He wants the night dimmer. */
  readonly calm?: boolean;
  readonly fixtures?: readonly Match[];
  readonly showDate: boolean;
  readonly showTime: boolean;
  readonly timeFormat: "12" | "24";
  readonly weather?: Weather;
  readonly weatherAt?: number;
}

export const idleFeed = (now: number, input: IdleFeedInput) => {
  const zone = saduZone();
  const language = saduLanguage();
  const midnight = (days: number) => {
    const utc = (localDay(now, zone) + days) * DAY_MS;
    return utc - zoneOffset(zone, utc);
  };
  const ahead = Array.from({ length: DAYS_AHEAD }, (_, index) => index);
  const games = upcomingMatches(input.fixtures ? [...input.fixtures] : undefined, now);
  const rank = (match: Match) => {
    const state = calledOff(match) ? "pre" : matchState(match)?.type?.state;
    return state === "in" ? 0 : Number(state !== "post") + 1;
  };
  return {
    rtl: language === "ar",
    zone,
    hour24: input.timeFormat === "24",
    am: language === "ar" ? "ص" : "AM",
    pm: language === "ar" ? "م" : "PM",
    // The hours in which the card is dimmer still: until each of them it is, or it is not.
    calm: input.calm ? calmHours(now) : [],
    showDate: input.showDate,
    showTime: input.showTime,
    days: ahead.map((days) => {
      const noon = midnight(days) + 12 * HOUR_MS;
      const offset = zoneOffset(zone, noon);
      return {
        from: midnight(days),
        to: midnight(days + 1),
        // Left out on the two days a year the clock is changed.
        ...(offset === zoneOffset(zone, midnight(days)) ? { offset } : {}),
        hijri: formatHijri(noon),
        date: formatFullDate(noon),
        moon: hijriDay(noon),
      };
    }),
    prayers: [-1, ...ahead]
      .map((days) => getPrayers(midnight(days) + 12 * HOUR_MS).filter(({ prayer }) => prayer))
      .reduce((all, day) => [...all, ...day], [])
      .map(({ at, name }) => {
        const fasting = fastingNow(at - 1);
        const word = fasting?.at === at ? IDLE_WORDS[fasting.kind === "iftar" ? "toIftar" : "toImsak"][language] : "";
        return { at, name, time: formatTime(at), fasting: word };
      }),
    weather: input.weather && input.weatherAt ? weatherLines(input.weather, input.weatherAt, now) : [],
    matches: [...games]
      .sort((one, other) => rank(one) - rank(other))
      .slice(0, GAMES)
      .reduce<ReturnType<typeof gameLines>>((all, match) => [...all, ...gameLines(match, now)], [])
      .filter(({ until }) => until > now),
  };
};
