import { calledOff, type Match, type Team } from "../dashboardData";
import { slimMatch } from "../matchFeed";

/** What the match sheet reads from ESPN, cut down to the parts it shows. */
interface RosterPlayer {
  readonly athlete: {
    readonly displayName?: string;
    readonly id?: string;
    readonly lastName?: string;
    readonly shortName?: string;
  };
  readonly formationPlace?: string;
  readonly jersey?: string;
  readonly plays?: readonly {
    readonly clock?: { readonly displayValue?: string };
    readonly didScore?: boolean;
    readonly ownGoal?: boolean;
    readonly redCard?: boolean;
    readonly substitution?: boolean;
    readonly yellowCard?: boolean;
  }[];
  readonly position?: { readonly abbreviation?: string };
  readonly starter?: boolean;
  readonly stats?: readonly { readonly name: string; readonly value?: number }[];
  readonly subbedIn?: boolean;
  readonly subbedOut?: boolean;
}

interface PastGame {
  readonly awayShootoutScore?: string;
  readonly awayTeamId?: string;
  readonly awayTeamScore?: string;
  readonly gameDate: string;
  readonly gameResult?: string;
  readonly homeShootoutScore?: string;
  readonly homeTeamId?: string;
  readonly homeTeamScore?: string;
  readonly id: string;
  readonly opponent?: { readonly displayName?: string; readonly id?: string };
}

export interface CenterReport {
  readonly boxscore?: {
    readonly teams?: readonly {
      readonly statistics?: readonly { readonly displayValue?: string; readonly name: string }[];
      readonly team: { readonly id?: string };
    }[];
  };
  readonly gameInfo?: {
    readonly officials?: readonly { readonly displayName: string }[];
    readonly venue?: { readonly fullName: string };
  };
  readonly header?: {
    readonly competitions?: Match["competitions"];
    readonly league?: { readonly name?: string; readonly slug?: string };
  };
  readonly keyEvents?: readonly {
    readonly clock?: { readonly displayValue?: string };
    readonly id?: string;
    readonly participants?: readonly { readonly athlete?: { readonly displayName?: string; readonly id?: string } }[];
    readonly scoringPlay?: boolean;
    readonly team?: { readonly id?: string };
    readonly type?: { readonly type?: string };
  }[];
  readonly lastFiveGames?: readonly {
    readonly events?: readonly PastGame[];
    readonly team: { readonly id?: string };
  }[];
  readonly rosters?: readonly {
    readonly formation?: string;
    readonly roster?: readonly RosterPlayer[];
    readonly team: { readonly id?: string };
  }[];
}

/** flatMap() is newer than the oldest TV browser SDU runs on. */
const pick = <T, R>(list: readonly T[], read: (entry: T, index: number) => R | undefined): R[] =>
  list.map(read).filter((entry): entry is NonNullable<typeof entry> => entry !== undefined);

// ---- What happened -------------------------------------------------------------------------------------------------

export type MomentKind = "goal" | "missed" | "own" | "penalty" | "red" | "yellow";
export interface Moment {
  readonly id: string;
  readonly kind: MomentKind;
  readonly minute: string;
  readonly player: string;
  readonly playerId?: string;
  readonly teamId?: string;
}

const momentKind = (type: string, scoring: boolean): MomentKind | undefined => {
  if (/own-goal/.test(type)) {
    return "own";
  }
  if (/penalty/.test(type)) {
    return scoring ? "penalty" : "missed";
  }
  if (/red-card/.test(type)) {
    return "red";
  }
  if (/yellow-card/.test(type)) {
    return "yellow";
  }
  return scoring || /^goal/.test(type) ? "goal" : undefined;
};

export const momentsOf = (summary: CenterReport | undefined): Moment[] =>
  pick(summary?.keyEvents ?? [], (event, index) => {
    const kind = momentKind(event.type?.type ?? "", event.scoringPlay === true);
    return (
      kind && {
        id: event.id ?? String(index),
        kind,
        minute: event.clock?.displayValue ?? "",
        player: event.participants?.[0]?.athlete?.displayName ?? "",
        playerId: event.participants?.[0]?.athlete?.id,
        teamId: event.team?.id,
      }
    );
  });

// ---- Numbers -------------------------------------------------------------------------------------------------------

export const STATS = [
  "possessionPct",
  "totalShots",
  "shotsOnTarget",
  "wonCorners",
  "passAccuracy",
  "saves",
  "foulsCommitted",
  "offsides",
] as const;
export type StatName = (typeof STATS)[number];
export interface StatRow {
  readonly away: number;
  readonly home: number;
  readonly name: StatName;
  readonly percent: boolean;
}

/** Both sides of each number, or nothing before kick-off (ESPN then sends season totals under other names). */
export const statsOf = (summary: CenterReport | undefined, homeId?: string, awayId?: string): StatRow[] => {
  const side = (id?: string) => {
    const rows = summary?.boxscore?.teams?.find((entry) => id && entry.team.id === id)?.statistics;
    const value = (name: string) => parseFloat(rows?.find((row) => row.name === name)?.displayValue ?? "");
    return (name: StatName) =>
      name === "passAccuracy" ? Math.round((value("accuratePasses") / value("totalPasses")) * 100) : value(name);
  };
  const home = side(homeId);
  const away = side(awayId);
  return STATS.map((name) => ({
    name,
    home: home(name),
    away: away(name),
    percent: name === "possessionPct" || name === "passAccuracy",
  })).filter((row) => Number.isFinite(row.home) && Number.isFinite(row.away));
};

export interface FormGame {
  readonly id: string;
  /** Enough of the game to open it; ESPN says which league it was once it is read. */
  readonly match: Match;
  readonly opponent: string;
  readonly opponentId?: string;
  /** Own penalties first, when they decided a draw. */
  readonly penalties?: string;
  readonly result: "D" | "L" | "W";
  readonly score: string;
}

/** ESPN finds a game under this name whatever its league is. */
export const ANY_LEAGUE = "all";

/** The last five of one team, newest first; the score starts with that team's own goals. */
export const formOf = (summary: CenterReport | undefined, teamId?: string, ownName = ""): FormGame[] =>
  pick(
    [...(summary?.lastFiveGames?.find((entry) => teamId && entry.team.id === teamId)?.events ?? [])].sort(
      (one, other) => Date.parse(other.gameDate) - Date.parse(one.gameDate),
    ),
    (game): FormGame | undefined => {
      const result = game.gameResult;
      if (result !== "W" && result !== "D" && result !== "L") {
        return undefined;
      }
      const atHome = game.homeTeamId === teamId;
      const own = atHome ? game.homeTeamScore : game.awayTeamScore;
      const their = atHome ? game.awayTeamScore : game.homeTeamScore;
      const ownKicks = Number((atHome ? game.homeShootoutScore : game.awayShootoutScore) ?? 0);
      const theirKicks = Number((atHome ? game.awayShootoutScore : game.homeShootoutScore) ?? 0);
      const side = (home: boolean): Team => ({
        homeAway: home ? "home" : "away",
        score: home ? game.homeTeamScore : game.awayTeamScore,
        team:
          home === atHome
            ? { id: teamId, displayName: ownName }
            : { id: game.opponent?.id, displayName: game.opponent?.displayName ?? "" },
      });
      return {
        id: game.id,
        match: {
          id: game.id,
          date: game.gameDate,
          league: { slug: ANY_LEAGUE },
          competitions: [{ status: { type: { state: "post" } }, competitors: [side(true), side(false)] }],
        },
        opponent: game.opponent?.displayName ?? "",
        opponentId: game.opponent?.id,
        result,
        score: own + " – " + their,
        penalties: ownKicks || theirKicks ? ownKicks + " – " + theirKicks : undefined,
      };
    },
  ).slice(0, 5);

// ---- Line-ups ------------------------------------------------------------------------------------------------------

export interface PitchPlayer {
  readonly card?: "red" | "yellow";
  readonly fullName: string;
  readonly goals: number;
  readonly id?: string;
  readonly name: string;
  readonly number: string;
  readonly position: string;
  /** What he did in this game, by ESPN's names. */
  readonly stats: Readonly<Record<string, number>>;
  /** The minute he left or came in. */
  readonly swap?: string;
}
export interface Lineup {
  readonly formation?: string;
  /** From the goalkeeper to the attack; each line from the team's own left to its right. */
  readonly lines: readonly (readonly PitchPlayer[])[];
  readonly substitutes: readonly PitchPlayer[];
}

const depthOf = (position: string) => {
  if (position === "G") {
    return 0;
  }
  if (/^(CD|CB|LB|RB|LWB|RWB|SW|D)(-|$)/.test(position)) {
    return 1;
  }
  if (/^DM/.test(position)) {
    return 2;
  }
  if (/^(CM|LM|RM|M)(-|$)/.test(position)) {
    return 3;
  }
  return /^AM/.test(position) ? 4 : 5;
};
const sideOf = (position: string) => {
  if (/^L/.test(position)) {
    return 0;
  }
  if (/-L$/.test(position)) {
    return 1;
  }
  if (/-R$/.test(position)) {
    return 3;
  }
  return /^R/.test(position) ? 4 : 2;
};

const pitchPlayer = (player: RosterPlayer): PitchPlayer => {
  const plays = player.plays ?? [];
  const swap = plays.find((play) => play.substitution)?.clock?.displayValue;
  const booked = plays.some((play) => play.yellowCard) ? "yellow" : undefined;
  return {
    name: player.athlete.lastName ?? player.athlete.shortName ?? player.athlete.displayName ?? "",
    id: player.athlete.id,
    fullName: player.athlete.displayName ?? player.athlete.lastName ?? "",
    position: player.position?.abbreviation ?? "",
    stats: (player.stats ?? []).reduce<Record<string, number>>(
      (all, { name, value }) => (value === undefined ? all : { ...all, [name]: value }),
      {},
    ),
    number: player.jersey ?? "",
    goals: plays.filter((play) => play.didScore && !play.ownGoal).length,
    card: plays.some((play) => play.redCard) ? "red" : booked,
    swap: player.subbedIn || player.subbedOut ? swap : undefined,
  };
};

export const lineupOf = (summary: CenterReport | undefined, teamId?: string): Lineup | undefined => {
  const side = summary?.rosters?.find((entry) => teamId && entry.team.id === teamId);
  const starters = (side?.roster ?? []).filter((player) => player.starter);
  if (starters.length < 7) {
    return undefined;
  }
  const position = (player: RosterPlayer) => player.position?.abbreviation ?? "";
  const ordered = [...starters].sort(
    (one, other) =>
      depthOf(position(one)) - depthOf(position(other)) ||
      Number(other.formationPlace ?? 0) - Number(one.formationPlace ?? 0),
  );
  // "4-2-3-1" says how many stand in each line; without it, players of the same depth share one.
  const counts = (side?.formation ?? "").split("-").map(Number);
  const known = counts.reduce((sum, count) => sum + count, 0) === ordered.length - 1;
  const lines: RosterPlayer[][] = [];
  if (known) {
    let from = 0;
    for (const count of [1, ...counts]) {
      lines.push(ordered.slice(from, from + count));
      from += count;
    }
  } else {
    for (let depth = 0; depth <= 5; depth++) {
      const line = ordered.filter((player) => depthOf(position(player)) === depth);
      if (line.length) {
        lines.push(line);
      }
    }
  }
  return {
    formation: known ? side?.formation : undefined,
    lines: lines.map((line) =>
      [...line].sort((one, other) => sideOf(position(one)) - sideOf(position(other))).map(pitchPlayer),
    ),
    substitutes: (side?.roster ?? []).filter((player) => !player.starter && player.subbedIn).map(pitchPlayer),
  };
};

/** A player of either team, wherever his name was pressed. */
export const playerOf = (summary: CenterReport | undefined, id: string | undefined): PitchPlayer | undefined => {
  for (const side of summary?.rosters ?? []) {
    const found = side.roster?.find((player) => id && player.athlete.id === id);
    if (found) {
      return pitchPlayer(found);
    }
  }
  return undefined;
};

// ---- League table --------------------------------------------------------------------------------------------------

export interface Standings {
  readonly children?: readonly {
    readonly name?: string;
    readonly standings?: {
      readonly entries?: readonly {
        readonly stats?: readonly { readonly name: string; readonly value?: number }[];
        readonly team: {
          readonly displayName: string;
          readonly id: string;
          readonly logos?: readonly { readonly href: string }[];
        };
      }[];
    };
  }[];
}
export interface TableRow {
  readonly difference: number;
  readonly drawn: number;
  readonly id: string;
  readonly lost: number;
  readonly name: string;
  readonly played: number;
  readonly points: number;
  readonly rank: number;
  readonly won: number;
}

export const tablesOf = (standings: Standings | undefined): TableRow[][] =>
  (standings?.children ?? [])
    .map((group) =>
      (group.standings?.entries ?? [])
        .map((entry) => {
          const value = (name: string) => entry.stats?.find((stat) => stat.name === name)?.value ?? 0;
          return {
            id: entry.team.id,
            name: entry.team.displayName,
            rank: value("rank"),
            played: value("gamesPlayed"),
            won: value("wins"),
            drawn: value("ties"),
            lost: value("losses"),
            difference: value("pointDifferential"),
            points: value("points"),
          };
        })
        .sort((one, other) => one.rank - other.rank),
    )
    .filter((rows) => rows.length > 1);

/** The group of the two teams (a continental league has one per region). */
export const tableFor = (tables: readonly TableRow[][], teamIds: readonly (string | undefined)[]) =>
  tables.find((rows) => rows.some((row) => teamIds.includes(row.id)));

// ---- Knock-out rounds ----------------------------------------------------------------------------------------------

export interface CupEvent extends Match {
  readonly season?: { readonly slug?: string; readonly year?: number };
}
export interface CupBoard {
  readonly events?: readonly CupEvent[];
  readonly leagues?: readonly {
    readonly calendar?: readonly (
      string | { readonly entries?: readonly { readonly label?: string; readonly startDate: string }[] }
    )[];
    readonly name?: string;
    readonly season?: { readonly endDate?: string; readonly startDate?: string; readonly year?: number };
  }[];
}
interface CupTeam extends Team {
  readonly advance?: boolean;
  readonly winner?: boolean;
}
export interface CupSide {
  readonly goals?: number;
  readonly id?: string;
  readonly logo?: string;
  readonly name: string;
  readonly penalties?: number;
}
export interface CupTie {
  readonly date: string;
  readonly id: string;
  readonly live: boolean;
  /** The game to open: the one to come or, once all is played, the last. */
  readonly match: Match;
  /** Not played to its end, and why. */
  readonly off?: "abandoned" | "cancelled" | "postponed";
  readonly over: boolean;
  readonly sides: readonly [CupSide, CupSide];
  /** 0 or 1 once somebody is through. */
  readonly winner?: number;
}
export interface CupRound {
  readonly name: string;
  readonly ties: readonly CupTie[];
}

const KNOCKOUT = /^(round-of-\d+|quarterfinals?|semifinals?|finals?|.*play-?offs?.*)$/;
const KNOCKOUT_LABEL = /round of|rd of|quarter|semi|final|play-?off/i;

/** When the knock-out part of this season starts; undefined for a plain league. */
export const knockoutStart = (board: CupBoard | undefined): number | undefined => {
  const league = board?.leagues?.[0];
  const phases = (league?.calendar ?? []).map((part) => (typeof part === "string" ? [] : (part.entries ?? [])));
  const first = pick(phases, (entries) => entries.find((entry) => KNOCKOUT_LABEL.test(entry.label ?? "")))[0];
  return first ? Date.parse(first.startDate) : undefined;
};

/**
 * Which slices of the scoreboard hold the cup. A pure cup is small, so whole calendar years; a competition with a
 * league stage before it is about 1 MB a year, so only its knock-out months, up to two months ahead.
 */
export const cupDates = (board: CupBoard, now: number): string[] => {
  const season = board.leagues?.[0]?.season;
  const start = knockoutStart(board);
  if (start === undefined || !season?.startDate || !season.endDate) {
    return [];
  }
  const seasonStart = new Date(season.startDate);
  const pure = start - seasonStart.getTime() < 14 * 24 * 3600000;
  const last = Math.min(Date.parse(season.endDate) - 24 * 3600000, now + 62 * 24 * 3600000);
  if (pure) {
    const years = [seasonStart.getUTCFullYear(), new Date(last).getUTCFullYear()];
    return [...new Set(years.map(String))];
  }
  const months: string[] = [];
  const at = new Date(start);
  for (at.setUTCDate(1); at.getTime() <= last; at.setUTCMonth(at.getUTCMonth() + 1)) {
    months.push(at.getUTCFullYear() + String(at.getUTCMonth() + 1).padStart(2, "0"));
  }
  return months;
};

const goalsOf = (team: CupTeam) => {
  const score = typeof team.score === "object" ? (team.score.value ?? team.score.displayValue) : team.score;
  const goals = parseInt(String(score ?? ""), 10);
  return Number.isFinite(goals) ? goals : undefined;
};

const tieOf = (games: readonly CupEvent[]): CupTie => {
  const first = games[0];
  const last = games[games.length - 1];
  const state = (game: CupEvent) => (game.competitions[0]?.status ?? game.status)?.type?.state;
  const teams = [...(first.competitions[0]?.competitors ?? [])].sort(
    (one, other) => Number(other.homeAway === "home") - Number(one.homeAway === "home"),
  );
  const side = (index: number): CupSide => {
    const team = teams[index];
    const own = games
      .filter((game) => state(game) !== "pre")
      .map((game) => game.competitions[0]?.competitors.find((entry) => entry.team.id === team?.team.id) as CupTeam);
    const goals = own.map((entry) => goalsOf(entry)).filter((value): value is number => value !== undefined);
    return {
      id: team?.team.id,
      name: team?.team.displayName ?? "",
      logo: team?.team.logo,
      goals: goals.length ? goals.reduce((sum, value) => sum + value, 0) : undefined,
      penalties: own[own.length - 1]?.shootoutScore,
    };
  };
  const off = calledOff(last);
  const over = !off && games.every((game) => state(game) === "post");
  const final = (last.competitions[0]?.competitors ?? []) as readonly CupTeam[];
  const through =
    final.find((team) => team.advance === true) ?? final.find((team) => games.length === 1 && team.winner);
  const winner = teams.findIndex((team) => through && team.team.id === through.team.id);
  return {
    id: first.id,
    date: (games.find((game) => state(game) !== "post") ?? last).date,
    live: !off && games.some((game) => state(game) === "in"),
    match: slimMatch(games.find((game) => state(game) !== "post") ?? last),
    ...(off ? { off } : {}),
    over,
    sides: [side(0), side(1)],
    winner: over && winner >= 0 ? winner : undefined,
  };
};

/** Games, each on its own. */
export const tiesOf = (events: readonly CupEvent[]): CupTie[] => events.map((event) => tieOf([event]));

const ROUND_REACH_MS = 6 * 24 * 3600000;
/**
 * The round a game belongs to. ESPN does not number them, but in a round every team plays once: from the game outwards,
 * each team's nearest game.
 */
export const roundAround = (events: readonly CupEvent[], match: { readonly date: string; readonly id: string }) => {
  const centre = Date.parse(match.date);
  const away = (event: CupEvent) => (event.id === match.id ? -1 : Math.abs(Date.parse(event.date) - centre));
  const taken = new Set<string>();
  const round: CupEvent[] = [];
  [...events]
    .filter((event) => away(event) <= ROUND_REACH_MS)
    .sort((one, other) => away(one) - away(other))
    .forEach((event) => {
      const teams = (event.competitions[0]?.competitors ?? []).map((team) => team.team.id ?? team.team.displayName);
      if (!teams.some((team) => taken.has(team)) && !round.some((other) => other.id === event.id)) {
        teams.forEach((team) => taken.add(team));
        round.push(event);
      }
    });
  return round.sort((one, other) => Date.parse(one.date) - Date.parse(other.date));
};

/** The months of scoreboards that hold the round of a game: its own and, near an edge, the one beside it. */
export const roundMonths = (date: string): string[] => {
  const centre = Date.parse(date);
  const month = (at: number) => new Date(at).toISOString().slice(0, 7).replace("-", "");
  return [...new Set([centre - ROUND_REACH_MS / 2, centre, centre + ROUND_REACH_MS / 2].map(month))];
};

/** The rounds of this season in order. Two legs of one tie become one, with their goals together. */
export const roundsOf = (events: readonly CupEvent[], year: number | undefined): CupRound[] => {
  const rounds = new Map<string, CupEvent[]>();
  [...events]
    .filter((event) => event.season?.year === year && KNOCKOUT.test(event.season?.slug ?? ""))
    .filter((event, index, all) => all.findIndex((other) => other.id === event.id) === index)
    .sort((one, other) => Date.parse(one.date) - Date.parse(other.date))
    .forEach((event) => {
      const name = event.season?.slug ?? "";
      rounds.set(name, [...(rounds.get(name) ?? []), event]);
    });
  return [...rounds].map(([name, games]) => {
    const ties = new Map<string, CupEvent[]>();
    games.forEach((game) => {
      const pair = (game.competitions[0]?.competitors ?? []).map((team) => team.team.id ?? team.team.displayName);
      const key = pair.sort().join("|");
      ties.set(key, [...(ties.get(key) ?? []), game]);
    });
    return { name, ties: [...ties.values()].map(tieOf) };
  });
};

const ROUND_SIZES: readonly [string, number][] = [
  ["round-of-16", 8],
  ["quarterfinals", 4],
  ["semifinals", 2],
  ["final", 1],
];

/** The road from the last sixteen to the final, with empty places for rounds not drawn yet; earlier rounds apart. */
export const cupRoad = (rounds: readonly CupRound[]) => {
  const slugOf = (name: string) => name.replace(/^(quarterfinal|semifinal)$/, "$1s").replace(/^finals$/, "final");
  const find = (name: string) => rounds.find((round) => slugOf(round.name) === name);
  const first = ROUND_SIZES.findIndex(([name]) => find(name));
  return {
    earlier: rounds.filter((round) => !ROUND_SIZES.some(([name]) => name === slugOf(round.name))),
    road:
      first < 0
        ? []
        : ROUND_SIZES.slice(first).map(([name, size]) => {
            const ties = find(name)?.ties ?? [];
            return { name, ties, open: Math.max(0, size - ties.length) };
          }),
  };
};

// ---- Scorers -------------------------------------------------------------------------------------------------------

export interface Statistics {
  readonly stats?: readonly {
    readonly leaders?: readonly {
      readonly athlete?: {
        readonly displayName?: string;
        readonly id?: string;
        readonly team?: { readonly displayName?: string; readonly id?: string };
      };
      readonly shortDisplayValue?: string;
      readonly value?: number;
    }[];
    readonly name?: string;
  }[];
}
export interface Season {
  readonly assists?: number;
  readonly goals?: number;
  readonly matches?: number;
}
export interface Scorer {
  readonly count: number;
  readonly id?: string;
  readonly name: string;
  readonly season: Season;
  readonly team?: string;
  readonly teamId?: string;
}
/** ESPN writes a season as "M: 14, G: 20: A: 4". */
export const seasonOf = (text = ""): Season => {
  const value = (letter: string) => {
    const found = new RegExp("\\b" + letter + ":\\s*(\\d+)").exec(text);
    return found ? Number(found[1]) : undefined;
  };
  return { matches: value("M"), goals: value("G"), assists: value("A") };
};
const SCORERS = 10;
export const scorersOf = (statistics: Statistics | undefined, name: "assistsLeaders" | "goalsLeaders"): Scorer[] =>
  (statistics?.stats?.find((entry) => entry.name === name)?.leaders ?? [])
    .filter((leader) => leader.athlete?.displayName && leader.value)
    .slice(0, SCORERS)
    .map((leader) => ({
      id: leader.athlete?.id,
      name: leader.athlete?.displayName ?? "",
      season: seasonOf(leader.shortDisplayValue),
      team: leader.athlete?.team?.displayName,
      teamId: leader.athlete?.team?.id,
      count: leader.value ?? 0,
    }));
