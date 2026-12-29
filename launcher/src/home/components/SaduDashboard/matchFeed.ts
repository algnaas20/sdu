import { isMatch, isWeather } from "./answers";
import type { Match } from "./dashboardData";

/**
 * Fixtures come from each team's schedule: a big file that rarely changes, read twice an hour. A game that has started
 * leaves that file, so its live score and its result come from its league's scoreboard of the day, about 25 KB.
 */
const MINUTE = 60 * 1000;
/** From kick-off: the game itself and about two hours in which its result stays on the card. */
export const RESULT_MS = 4 * 60 * MINUTE;
export const SCHEDULE_AGE_MS = 30 * MINUTE;
const LIVE_MS = 20 * 1000;
const EARLY_MS = 2 * MINUTE;
const SAVED_FIXTURES = 6;

const stateOf = (match: Match) => (match.competitions[0]?.status ?? match.status)?.type?.state;

export const hasStarted = (match: Match, now: number) => {
  const sinceKickoff = now - Date.parse(match.date);
  return sinceKickoff > -EARLY_MS && sinceKickoff < RESULT_MS;
};

/** The new schedule, plus the games that dropped out of it because they started. */
export const keepStarted = (before: readonly Match[], next: readonly Match[], now: number): Match[] => [
  ...before.filter((match) => hasStarted(match, now) && !next.some((entry) => entry.id === match.id)),
  ...next,
];

// Scoreboards are filed under the day in New York.
const boardDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** The day a game is filed under, as the scoreboards want it. */
export const boardDayOf = (date: string) => boardDay.format(Date.parse(date)).replace(/\D/g, "");

/** The scoreboard a game is on; empty when its league has no usable name. */
export const boardOf = (match: Match) =>
  /^[a-z0-9._-]+$/.test(match.league?.slug ?? "")
    ? match.league?.slug + "/scoreboard?dates=" + boardDayOf(match.date)
    : "";

/** One path per league and day for the games now on; games already over are not asked about again. */
export const scoreboards = (events: readonly Match[], now: number): string[] => {
  const paths = events
    .filter((match) => hasStarted(match, now) && stateOf(match) !== "post")
    .map(boardOf)
    .filter((path) => path !== "");
  return [...new Set(paths)];
};

/** Puts the score and state of the scoreboard on the fixtures; the league's name stays the schedule's. */
export const withScores = (events: readonly Match[], board: readonly Match[]): Match[] =>
  events.map((match) => {
    const live = board.find((entry) => entry.id === match.id);
    return live?.competitions[0]?.competitors?.length ? { ...match, competitions: live.competitions } : match;
  });

/** How long until the next look: seconds during a game, else five minutes, but never past a kick-off. */
export const nextLook = (events: readonly Match[], now: number) => {
  if (events.some((match) => hasStarted(match, now) && stateOf(match) !== "post")) {
    return LIVE_MS;
  }
  const waits = events.map((match) => Date.parse(match.date) - EARLY_MS - now).filter((wait) => wait > 0);
  return Math.max(1000, Math.min(5 * MINUTE, ...waits));
};

const read = <T>(name: string): T | undefined => {
  try {
    const text = localStorage.getItem(name);
    return text ? (JSON.parse(text) as T) : undefined;
  } catch {
    return undefined;
  }
};
const write = (name: string, value: unknown) => {
  try {
    localStorage.setItem(name, JSON.stringify(value));
  } catch {
    // Without storage the cards only lose their content across a restart.
  }
};

export interface SavedMatches {
  readonly at: number;
  /** The fixtures of each team, in the order the owner chose. */
  readonly fixtures: Match[][];
  readonly key: string;
  /** Teams whose file has never come: nothing known of their games, which is not the same as no games. */
  readonly unknown?: readonly boolean[];
}

const MATCHES = "sdu.matches.v1";
/** The parts of ESPN's answer SDU shows; the rest (links, odds, broadcasts) is not kept. */
export const slimMatch = ({ id, date, league, status, competitions }: Match): Match => ({
  id,
  date,
  league: league && { name: league.name, slug: league.slug },
  status,
  competitions: competitions.slice(0, 1).map((game) => ({
    status: game.status,
    ...(game.timeValid === false ? { timeValid: false } : {}),
    venue: game.venue && { fullName: game.venue.fullName },
    competitors: game.competitors.map(({ homeAway, score, shootoutScore, team }) => ({
      homeAway,
      score,
      ...(shootoutScore === undefined ? {} : { shootoutScore }),
      team: { id: team.id, displayName: team.displayName, color: team.color, logo: team.logo },
    })),
  })),
});
const slim = (events: readonly Match[]) => events.slice(0, SAVED_FIXTURES).map(slimMatch);

export const readMatches = (key: string) => {
  const saved = read<SavedMatches>(MATCHES);
  return saved?.key === key && Array.isArray(saved.fixtures) && saved.fixtures.every(Array.isArray)
    ? { ...saved, fixtures: saved.fixtures.map((games) => games.filter(isMatch)) }
    : undefined;
};
export const saveMatches = (saved: SavedMatches) => write(MATCHES, { ...saved, fixtures: saved.fixtures.map(slim) });

export interface SavedWeather<T> {
  readonly at: number;
  /** Micrograms per cubic metre; missing until its own answer came. */
  readonly dust?: number;
  readonly place: string;
  readonly weather: T;
}
const WEATHER = "sdu.weather.v1";
const WEATHER_KEPT_MS = 12 * 60 * MINUTE;
export const readWeather = <T>(place: string, now: number) => {
  const saved = read<SavedWeather<T>>(WEATHER);
  return saved?.place === place && now - saved.at < WEATHER_KEPT_MS && isWeather(saved.weather) ? saved : undefined;
};
export const saveWeather = <T>(saved: SavedWeather<T>) => write(WEATHER, saved);

/** After a failure on Home: whatever was kept may be the reason. */
export const forgetAnswers = () => {
  try {
    localStorage.removeItem(MATCHES);
    localStorage.removeItem(WEATHER);
  } catch {
    // Nothing was kept.
  }
};
