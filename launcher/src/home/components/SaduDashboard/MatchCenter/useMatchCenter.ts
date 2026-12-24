import { useEffect, useState } from "preact/hooks";

import { ESPN, loadJson, type Match, matchState } from "../dashboardData";
import { slimMatch } from "../matchFeed";

import {
  type CenterReport,
  type CupBoard,
  cupDates,
  type CupEvent,
  type CupRound,
  type CupTie,
  knockoutStart,
  roundsOf,
  type Scorer,
  scorersOf,
  type Standings,
  type Statistics,
  type TableRow,
  tablesOf,
  tiesOf,
} from "./matchReport";

const TABLE_URL = "https://site.api.espn.com/apis/v2/sports/soccer/";
const LIVE_MS = 20 * 1000;
const QUIET_MS = 60 * 1000;
const KEPT_MS = 10 * 60 * 1000;

/** Only the finished answer is kept, never ESPN's file: a year of a cup is 200 KB of text and a few KB of rounds. */
const kept = new Map<string, { at: number; value: Promise<unknown> }>();
const keep = <T>(key: string, load: () => Promise<T>): Promise<T> => {
  const saved = kept.get(key);
  if (saved && Date.now() - saved.at < KEPT_MS) {
    return saved.value as Promise<T>;
  }
  const value = load();
  kept.set(key, { at: Date.now(), value });
  value.catch(() => kept.delete(key));
  return value;
};

const useKept = <T>(key: string | undefined, load: () => Promise<T>) => {
  const [answer, setAnswer] = useState<{ failed?: boolean; key: string; value?: T }>();
  useEffect(() => {
    if (!key) {
      return;
    }
    let active = true;
    keep(key, load)
      .then((value) => active && setAnswer({ key, value }))
      .catch(() => active && setAnswer({ key, failed: true }));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names what `load` fetches
  }, [key]);
  return answer?.key === key ? answer : undefined;
};

export const leagueOf = (match: Match | undefined) => {
  const slug = match?.league?.slug;
  return slug && /^[a-z0-9._-]+$/.test(slug) ? slug : undefined;
};

export const useReport = (match: Match | undefined) => {
  const [saved, setSaved] = useState<{ data: CenterReport; id: string }>();
  const id = match?.id;
  const league = leagueOf(match);
  const state = match && matchState(match)?.type?.state;
  useEffect(() => {
    if (!id || !/^\d+$/.test(id) || !league) {
      return;
    }
    let active = true;
    const update = () => {
      if (!document.hidden) {
        void loadJson<CenterReport>(ESPN + league + "/summary?event=" + id, true)
          .then((data) => active && setSaved({ id, data }))
          .catch(() => {});
      }
    };
    update();
    // A finished game does not change any more.
    const timer = state === "post" ? 0 : window.setInterval(update, state === "in" ? LIVE_MS : QUIET_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [id, league, state]);
  return saved?.id === id ? saved?.data : undefined;
};

/** A scoreboard does not repeat on each game which league it belongs to. */
const inLeague = (board: CupBoard | undefined, slug: string | undefined): CupEvent[] =>
  (board?.events ?? []).map((event) => ({ ...event, league: { name: board?.leagues?.[0]?.name, slug } }));

/** The league's tables, and whether it has a knock-out part. */
export const useLeague = (league: string | undefined) =>
  useKept<{ knockout: boolean; round: CupTie[]; tables: TableRow[][] }>(league && "league " + league, async () => {
    const [standings, board] = await Promise.all([
      loadJson<Standings>(TABLE_URL + league + "/standings").catch(() => undefined),
      loadJson<CupBoard>(ESPN + league + "/scoreboard").catch(() => undefined),
    ]);
    if (!standings && !board) {
      throw new Error("No league");
    }
    return {
      tables: tablesOf(standings),
      knockout: knockoutStart(board) !== undefined,
      round: tiesOf(inLeague(board, league)),
    };
  });

/** The rounds of the cup, read only when somebody opens them. */
export const useCup = (league: string | undefined, wanted: boolean) =>
  useKept<CupRound[]>(wanted && league ? "cup " + league : undefined, async () => {
    const board = await loadJson<CupBoard>(ESPN + league + "/scoreboard");
    const year = board.leagues?.[0]?.season?.year;
    const events: CupEvent[] = [];
    for (const dates of cupDates(board, Date.now())) {
      // One after another: each file is big for a TV.
      const part = await loadJson<CupBoard>(ESPN + league + "/scoreboard?dates=" + dates);
      events.push(...inLeague(part, league));
      if (events.some((event) => event.season?.year === year && event.season?.slug === "final")) {
        break;
      }
    }
    return roundsOf(events, year);
  });

/** Goals and assists. The file is large (about 670 KB), so it too is read only when somebody opens the page. */
export const useScorers = (league: string | undefined, wanted: boolean) =>
  useKept<{ assists: Scorer[]; goals: Scorer[] }>(wanted && league ? "scorers " + league : undefined, async () => {
    const statistics = await loadJson<Statistics>(ESPN + league + "/statistics");
    return { goals: scorersOf(statistics, "goalsLeaders"), assists: scorersOf(statistics, "assistsLeaders") };
  });

const RESULTS = 5;
const FRESH_RESULT_MS = 200 * 24 * 3600 * 1000;
/** The team's last results, oldest first, to look back from its next game. */
export const useResults = (teamId: number | undefined) =>
  useKept<Match[]>(teamId ? "results " + teamId : undefined, async () => {
    const read = async (query: string) =>
      ((await loadJson<{ events?: Match[] }>(ESPN + "all/teams/" + teamId + "/schedule" + query)).events ?? [])
        .filter((match) => matchState(match)?.type?.state === "post")
        .sort((one, other) => Date.parse(one.date) - Date.parse(other.date));
    const recent = (games: readonly Match[]) =>
      games
        .filter((match) => Date.now() - Date.parse(match.date) < FRESH_RESULT_MS)
        .slice(-RESULTS)
        .map(slimMatch);
    // A national team has no running season: ESPN answers with an old one until it is asked for this year.
    const games = recent(await read(""));
    return games.length ? games : recent(await read("?season=" + new Date().getFullYear()));
  });

const COMING = 5;
/** The next games of any team, nearest first. */
export const useComing = (teamId: number | undefined) =>
  useKept<Match[]>(teamId ? "coming " + teamId : undefined, async () =>
    ((await loadJson<{ events?: Match[] }>(ESPN + "all/teams/" + teamId + "/schedule?fixture=true")).events ?? [])
      .filter((match) => matchState(match)?.type?.state !== "post")
      .sort((one, other) => Date.parse(one.date) - Date.parse(other.date))
      .slice(0, COMING)
      .map(slimMatch),
  );

const PLAYER_URL = "https://sports.core.api.espn.com/v2/sports/soccer/leagues/";
export interface PlayerFacts {
  readonly age?: number;
  readonly citizenship?: string;
  /** Inches. */
  readonly height?: number;
}
export const usePlayer = (league: string | undefined, id: string | undefined) =>
  useKept<PlayerFacts>(league && id && /^\d+$/.test(id) ? "player " + league + " " + id : undefined, async () => {
    const { age, citizenship, height } = await loadJson<PlayerFacts>(PLAYER_URL + league + "/athletes/" + id);
    return { age, citizenship, height };
  })?.value;
