import type { Alerts } from "../alerts";

/** Where the scores come from, the same address as the matches card's. */
export const SCORES = "https://site.api.espn.com/apis/site/v2/sports/soccer/";
/** One of these after SCORES, and nothing else, is ever asked for. */
export const BOARD = /^[a-z0-9._-]+\/scoreboard\?dates=\d{8}$/;
const MINUTE = 60_000;
const EARLY_MS = 2 * MINUTE;
/** Kick-off to the last kick, with extra time and penalties. */
const GAME_MS = 200 * MINUTE;
/** After a longer silence what changed meanwhile is old: the TV slept, or the network was away. */
const SILENT_MS = 5 * MINUTE;

export interface GoalSide {
  readonly id: string;
  /** One of his teams. */
  readonly mine: boolean;
  readonly name: string;
}
export interface GoalGame {
  readonly at: number;
  readonly away: GoalSide;
  readonly home: GoalSide;
  readonly id: string;
  /** The scoreboard it is on (BOARD). */
  readonly path: string;
}
/** Everything a TV needs to tell of a goal by itself, over other apps and while Home sleeps. */
export interface GoalPlan {
  readonly alerts: Alerts;
  /** The apps over which he wants none, when he left some out. */
  readonly except: readonly string[];
  readonly games: readonly GoalGame[];
  /** «هدف!» in the language of the launcher. */
  readonly word: string;
}
/** What is shown: «هدف! الهلال», «الهلال 2 - 1 النصر», and the minute. */
export interface Goal {
  readonly line: string;
  readonly minute: string;
  readonly what: string;
}
/** How a TV tells of a goal outside Home; missing where it cannot. */
export interface TvGoals {
  configure(plan: GoalPlan): void;
}

/** The part of a scoreboard this reads. */
export interface Scored {
  readonly competitions?: readonly {
    readonly competitors?: readonly {
      readonly homeAway?: string;
      readonly score?: unknown;
      readonly team?: { readonly id?: string };
    }[];
  }[];
  readonly id?: string;
  readonly status?: { readonly displayClock?: string; readonly type?: { readonly state?: string } };
}

/** The games that may be on now. */
export const gamesOn = (games: readonly GoalGame[], now: number) =>
  games.filter(({ at }) => now > at - EARLY_MS && now < at + GAME_MS);

const scoreOf = (event: Scored, side: GoalSide) => {
  const found = event.competitions?.[0]?.competitors?.find((one) => one.team?.id === side.id);
  const score = Number(found?.score);
  return found && found.score !== "" && Number.isInteger(score) && score >= 0 ? score : undefined;
};

/** Remembers the scores and says what is new. The first look at a game only tells how it stands. */
export const createGoalKeeper = () => {
  const known: Record<string, { away: number; home: number; seen: number }> = {};
  const over: Record<string, boolean> = {};
  return {
    /** Games that are worth another look. */
    wanted: (games: readonly GoalGame[], now: number) => gamesOn(games, now).filter(({ id }) => !over[id]),
    look(games: readonly GoalGame[], events: readonly Scored[], word: string, now: number): Goal[] {
      const goals: Goal[] = [];
      games.forEach((game) => {
        const event = events.find(({ id }) => id === game.id);
        const home = event && scoreOf(event, game.home);
        const away = event && scoreOf(event, game.away);
        if (!event || home === undefined || away === undefined) {
          return;
        }
        const before = known[game.id];
        known[game.id] = { home, away, seen: now };
        if (event.status?.type?.state === "post") {
          over[game.id] = true;
        }
        // A goal that was taken back lowers the score, and nobody is told.
        if (!before || now - before.seen > SILENT_MS) {
          return;
        }
        const scorer = [home > before.home && game.home, away > before.away && game.away].find(
          (side) => side && side.mine,
        );
        if (scorer) {
          goals.push({
            what: word + " " + scorer.name,
            line: game.home.name + " " + home + " - " + away + " " + game.away.name,
            minute: event.status?.displayClock ?? "",
          });
        }
      });
      return goals;
    },
  };
};
