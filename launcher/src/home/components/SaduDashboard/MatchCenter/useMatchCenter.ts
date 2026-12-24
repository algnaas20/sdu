import { useEffect, useState } from "preact/hooks";

import { isMatch } from "../answers";
import { calledOff, ESPN, loadJson, type Match, matchState } from "../dashboardData";
import { boardDayOf, slimMatch } from "../matchFeed";

import {
  type CenterReport,
  type CupBoard,
  cupDates,
  type CupEvent,
  type CupRound,
  type CupTie,
  knockoutStart,
  type PitchPlayer,
  roundAround,
  roundMonths,
  roundsOf,
  type Scorer,
  scorersOf,
  type Standings,
  type Statistics,
  type TableRow,
  tablesOf,
  tiesOf,
} from "./matchReport";
import { type PlayerNumbers, ratingFrom } from "./rating";

const TABLE_URL = "https://site.api.espn.com/apis/v2/sports/soccer/";
const LIVE_MS = 20 * 1000;
const QUIET_MS = 60 * 1000;
const RETRY_MS = 15 * 1000;
const KEPT_MS = 10 * 60 * 1000;
const KEPT_ANSWERS = 80;

/** Nobody looks: an app is in front, or the idle screen lies over the sheet. */
const resting = () => document.hidden || document.body.hasAttribute("data-sadu-idle-on");

/** Only the finished answer is kept, never ESPN's file: a year of a cup is 200 KB of text and a few KB of rounds. */
const kept = new Map<string, { at: number; value: Promise<unknown> }>();
const keep = <T>(key: string, load: () => Promise<T>): Promise<T> => {
  const saved = kept.get(key);
  if (saved && Date.now() - saved.at < KEPT_MS) {
    return saved.value as Promise<T>;
  }
  const value = load();
  kept.delete(key);
  kept.set(key, { at: Date.now(), value });
  if (kept.size > KEPT_ANSWERS) {
    kept.delete([...kept.keys()][0]);
  }
  value.catch(() => kept.delete(key));
  return value;
};

/** `again` says after how long an answer is asked for anew while its page is open; a failed one always is. */
const useKept = <T>(key: string | undefined, load: () => Promise<T>, again?: (value: T) => number | undefined) => {
  const [answer, setAnswer] = useState<{ failed?: boolean; key: string; value?: T }>();
  useEffect(() => {
    if (!key) {
      return;
    }
    let turn = 0;
    let timer = 0;
    const later = (wait: number, fresh: boolean) => {
      timer = window.setTimeout(() => {
        if (resting()) {
          later(Math.min(wait, QUIET_MS), fresh);
          return;
        }
        if (fresh) {
          kept.delete(key);
        }
        read();
      }, wait);
    };
    const read = () => {
      window.clearTimeout(timer);
      const mine = ++turn;
      keep(key, load)
        .then((value) => {
          if (mine !== turn) {
            return;
          }
          setAnswer({ key, value });
          const wait = again?.(value);
          if (wait) {
            later(wait, true);
          }
        })
        .catch(() => {
          if (mine === turn) {
            setAnswer((current) => (current?.key === key && current.value ? current : { key, failed: true }));
            later(RETRY_MS, false);
          }
        });
    };
    // A sheet left open under an app, the idle screen or a TV that was off: days may have gone by. What is still fresh
    // is not fetched again.
    const back = () => {
      if (!resting()) {
        read();
      }
    };
    read();
    document.addEventListener("visibilitychange", back);
    document.addEventListener("sadu-idle-end", back);
    return () => {
      turn = -1;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", back);
      document.removeEventListener("sadu-idle-end", back);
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
    let timer = 0;
    const update = () => {
      const next = (wait: number) => {
        if (active) {
          timer = window.setTimeout(update, wait);
        }
      };
      if (resting()) {
        next(state === "in" ? LIVE_MS : QUIET_MS);
        return;
      }
      void loadJson<CenterReport>(ESPN + league + "/summary?event=" + id, true)
        .then((data) => {
          if (active) {
            setSaved({ id, data });
          }
          // A finished game does not change any more.
          if (state !== "post") {
            next(state === "in" ? LIVE_MS : QUIET_MS);
          }
        })
        .catch(() => next(RETRY_MS));
    };
    update();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [id, league, state]);
  return saved?.id === id ? saved?.data : undefined;
};

/** A scoreboard does not repeat on each game which league it belongs to. */
const inLeague = (board: CupBoard | undefined, slug: string | undefined): CupEvent[] =>
  (board?.events ?? [])
    .filter(isMatch)
    .map((event) => ({ ...event, league: { name: board?.leagues?.[0]?.name, slug } }));

/** The league's tables, and whether it has a knock-out part. */
export const useLeague = (league: string | undefined) =>
  useKept<{ knockout: boolean; tables: TableRow[][] }>(league && "league " + league, async () => {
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
    };
  });

/** A timer holds 24 days at most; beyond that it fires at once, again and again. */
const LONGEST_MS = 24 * 3600 * 1000;
/** ESPN gives a hundred games unless it is asked for more. */
const ALL_GAMES = "limit=500&dates=";
const ROUND_MS = 60 * 1000;
const PLAYING_MS = 3 * 3600 * 1000;
/** The round last read, as ESPN sent it: while somebody follows its games, only their days are read again. */
let lastRound: { at: number; events: CupEvent[]; key: string } | undefined;

/** The whole round of a game. Months of scoreboards are big, so it is read only when somebody opens it. */
export const useRound = (league: string | undefined, match: Match | undefined, wanted: boolean) => {
  const key = wanted && league && match ? "round " + league + " " + match.id : undefined;
  const playing = (event: Match) => {
    const since = Date.now() - Date.parse(event.date);
    return matchState(event)?.type?.state !== "post" && !calledOff(event) && since > -ROUND_MS && since < PLAYING_MS;
  };
  return useKept<CupTie[]>(
    key,
    async () => {
      if (!key || !match) {
        return [];
      }
      const read = async (dates: string) =>
        inLeague(await loadJson<CupBoard>(ESPN + league + "/scoreboard?" + ALL_GAMES + dates, true), league);
      const last = lastRound;
      const age = Date.now() - (last?.at ?? 0);
      if (last?.key === key && age >= 0 && age < KEPT_MS) {
        const days = [...new Set(last.events.filter(playing).map((event) => boardDayOf(event.date)))];
        for (const day of days) {
          const fresh = await read(day);
          last.events = last.events.map((event) => fresh.find((entry) => entry.id === event.id) ?? event);
        }
        last.at = Date.now();
        return tiesOf(last.events);
      }
      const events: CupEvent[] = [];
      for (const month of roundMonths(match.date)) {
        events.push(...(await read(month)));
      }
      const round = roundAround(events, match);
      lastRound = { key, events: round, at: Date.now() };
      return tiesOf(round);
    },
    () => {
      const events = lastRound?.events ?? [];
      if (events.some(playing)) {
        return ROUND_MS;
      }
      // A page left open looks again when the next game of the round has started.
      const waits = events.map((event) => Date.parse(event.date) - Date.now()).filter((wait) => wait > 0);
      return waits.length ? Math.min(...waits, LONGEST_MS) + ROUND_MS : undefined;
    },
  );
};

/** The rounds of the cup, read only when somebody opens them. */
export const useCup = (league: string | undefined, wanted: boolean) =>
  useKept<CupRound[]>(wanted && league ? "cup " + league : undefined, async () => {
    const board = await loadJson<CupBoard>(ESPN + league + "/scoreboard");
    const year = board.leagues?.[0]?.season?.year;
    const events: CupEvent[] = [];
    for (const dates of cupDates(board, Date.now())) {
      // One after another: each file is big for a TV.
      const part = await loadJson<CupBoard>(ESPN + league + "/scoreboard?" + ALL_GAMES + dates);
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

const RESULTS = 10;
const FRESH_RESULT_MS = 200 * 24 * 3600 * 1000;
/** The team's last results, oldest first, to look back from its next game. */
export const useResults = (teamId: number | undefined) =>
  useKept<Match[]>(teamId ? "results " + teamId : undefined, async () => {
    const read = async (query: string) =>
      ((await loadJson<{ events?: Match[] }>(ESPN + "all/teams/" + teamId + "/schedule" + query)).events ?? [])
        .filter((match) => isMatch(match) && matchState(match)?.type?.state === "post" && !calledOff(match))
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

const COMING = 10;
/** The next games of any team, nearest first. */
export const useComing = (teamId: number | undefined) =>
  useKept<Match[]>(teamId ? "coming " + teamId : undefined, async () =>
    ((await loadJson<{ events?: Match[] }>(ESPN + "all/teams/" + teamId + "/schedule?fixture=true")).events ?? [])
      .filter((match) => isMatch(match) && matchState(match)?.type?.state !== "post")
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
interface PlayerSheet {
  readonly splits?: {
    readonly categories?: readonly {
      readonly stats?: readonly { readonly name: string; readonly value?: number }[];
    }[];
  };
}
/** One game as the marks need it. */
export interface RatedGame {
  readonly id: string;
  readonly league: string;
}
/** A player's sheet is 25 KB of text; only his mark is kept. */
const ratingOf = (game: RatedGame, teamId: string, player: PitchPlayer) =>
  keep(["rating", game.id, player.id].join(" "), async () => {
    const event = PLAYER_URL + game.league + "/events/" + game.id + "/competitions/" + game.id;
    const sheet = await loadJson<PlayerSheet>(
      event + "/competitors/" + teamId + "/roster/" + player.id + "/statistics/0",
    );
    const numbers: Record<string, number | undefined> = {};
    sheet.splits?.categories?.forEach((group) =>
      group.stats?.forEach(({ name, value }) => {
        numbers[name] = value;
      }),
    );
    return ratingFrom(player.position, numbers satisfies PlayerNumbers);
  });

const AT_ONCE = 4;
/** The marks of these players by their ids, all at once when the last has come; one that fails is left out. */
export const useRatings = (
  game: RatedGame | undefined,
  teamId: string | undefined,
  players: readonly PitchPlayer[],
): Readonly<Record<string, number>> | undefined => {
  const [answer, setAnswer] = useState<{ key: string; marks: Record<string, number> }>();
  const known = players.filter((player) => player.id && /^\d+$/.test(player.id));
  const key = game && teamId && known.length ? [game.id, teamId, ...known.map((player) => player.id)].join(" ") : "";
  useEffect(() => {
    if (!key || !game || !teamId) {
      return;
    }
    let active = true;
    const marks: Record<string, number> = {};
    const queue = [...known];
    const work = async () => {
      for (let player = queue.shift(); active && player; player = queue.shift()) {
        const mark = await ratingOf(game, teamId, player).catch(() => undefined);
        if (mark !== undefined && player.id) {
          marks[player.id] = mark;
        }
      }
    };
    void Promise.all(Array.from({ length: AT_ONCE }, work)).then(() => active && setAnswer({ key, marks }));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key names the game, the team and the players
  }, [key]);
  return answer?.key === key ? answer.marks : undefined;
};

export const usePlayer = (league: string | undefined, id: string | undefined) =>
  useKept<PlayerFacts>(league && id && /^\d+$/.test(id) ? "player " + league + " " + id : undefined, async () => {
    const { age, citizenship, height } = await loadJson<PlayerFacts>(PLAYER_URL + league + "/athletes/" + id);
    return { age, citizenship, height };
  })?.value;
