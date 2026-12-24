import { describe, expect, test } from "vitest";

import {
  type CenterReport,
  type CupBoard,
  cupDates,
  type CupEvent,
  cupRoad,
  formOf,
  lineupOf,
  momentsOf,
  roundAround,
  roundMonths,
  roundsOf,
  statsOf,
} from "./matchReport";

const player = (place: number, position: string, extra = {}) => ({
  starter: true,
  formationPlace: String(place),
  jersey: String(place),
  position: { abbreviation: position },
  athlete: { lastName: position },
  ...extra,
});

describe("line-up", () => {
  test("lines follow the formation, each from left to right", () => {
    const report: CenterReport = {
      rosters: [
        {
          team: { id: "1" },
          formation: "4-2-3-1",
          roster: [
            player(1, "G"),
            player(6, "CD-L"),
            player(5, "CD-R"),
            player(3, "LB"),
            player(2, "RB"),
            player(10, "AM"),
            player(4, "LM"),
            player(8, "RM"),
            player(9, "F", { plays: [{ didScore: true }, { didScore: true }, { yellowCard: true }] }),
            player(11, "AM-L"),
            player(7, "AM-R"),
            player(0, "SUB", {
              starter: false,
              subbedIn: true,
              plays: [{ substitution: true, clock: { displayValue: "72'" } }],
            }),
          ],
        },
      ],
    };
    const lineup = lineupOf(report, "1");
    expect(lineup?.lines.map((line) => line.map((entry) => entry.name))).toEqual([
      ["G"],
      ["LB", "CD-L", "CD-R", "RB"],
      ["LM", "RM"],
      ["AM-L", "AM", "AM-R"],
      ["F"],
    ]);
    expect(lineup?.lines[4][0]).toMatchObject({ goals: 2, card: "yellow" });
    expect(lineup?.substitutes[0].swap).toBe("72'");
    expect(lineupOf({ rosters: [{ team: { id: "1" }, roster: [] }] }, "1")).toBeUndefined();
  });
});

test("goals, cards and missed penalties are told apart; substitutions are left out", () => {
  const event = (type: string, scoringPlay = false) => ({ type: { type }, scoringPlay, clock: { displayValue: "1'" } });
  const report = {
    keyEvents: [
      event("kickoff"),
      event("goal---header", true),
      event("penalty---scored", true),
      event("penalty---missed"),
      event("own-goal", true),
      event("substitution"),
      event("yellow-card"),
      event("red-card"),
    ],
  };
  expect(momentsOf(report).map((moment) => moment.kind)).toEqual(["goal", "penalty", "missed", "own", "yellow", "red"]);
});

test("numbers need both sides, and season totals before kick-off are not match numbers", () => {
  const side = (id: string, passes: number) => ({
    team: { id },
    statistics: [
      { name: "possessionPct", displayValue: "50" },
      { name: "accuratePasses", displayValue: String(passes) },
      { name: "totalPasses", displayValue: "200" },
    ],
  });
  expect(statsOf({ boxscore: { teams: [side("1", 150), side("2", 100)] } }, "1", "2")).toEqual([
    { name: "possessionPct", home: 50, away: 50, percent: true },
    { name: "passAccuracy", home: 75, away: 50, percent: true },
  ]);
  const before = { team: { id: "1" }, statistics: [{ name: "totalGoals", displayValue: "37" }] };
  expect(statsOf({ boxscore: { teams: [before, { ...before, team: { id: "2" } }] } }, "1", "2")).toEqual([]);
});

test("form counts the team's own goals first, newest first", () => {
  const game = (id: string, gameDate: string) => ({
    id,
    gameDate,
    gameResult: "W",
    homeTeamId: "9",
    awayTeamId: "1",
    homeTeamScore: "0",
    awayTeamScore: "2",
  });
  const report = { lastFiveGames: [{ team: { id: "1" }, events: [game("a", "2026-11-01"), game("b", "2026-12-01")] }] };
  expect(formOf(report, "1").map((entry) => [entry.id, entry.score])).toEqual([
    ["b", "2 – 0"],
    ["a", "2 – 0"],
  ]);
});

test("a draw won on penalties says so, own kicks first", () => {
  const game = {
    id: "q",
    gameDate: "2026-10-03",
    gameResult: "W",
    homeTeamId: "2",
    awayTeamId: "1",
    homeTeamScore: "0",
    awayTeamScore: "0",
    homeShootoutScore: "2",
    awayShootoutScore: "3",
  };
  const report = { lastFiveGames: [{ team: { id: "1" }, events: [game] }] };
  expect(formOf(report, "1")[0]).toMatchObject({ result: "W", score: "0 – 0", penalties: "3 – 2" });
});

describe("cup", () => {
  const game = (id: string, slug: string, date: string, teams: readonly [string, number, object?][], state = "post") =>
    ({
      id,
      date,
      season: { slug, year: 2026 },
      competitions: [
        {
          status: { type: { state } },
          competitors: teams.map(([team, score, extra], index) => ({
            homeAway: index ? "away" : "home",
            score: String(score),
            team: { id: team, displayName: team },
            ...extra,
          })),
        },
      ],
    }) as CupEvent;

  test("penalties decide a tie, two legs add up, last season is left out", () => {
    const rounds = roundsOf(
      [
        game("1", "round-of-32", "2026-08-16", [
          ["A", 0, { advance: true, shootoutScore: 3 }],
          ["B", 0, { advance: false, shootoutScore: 2 }],
        ]),
        game("2", "round-of-16", "2027-01-11", [
          ["A", 1],
          ["C", 2],
        ]),
        game("3", "round-of-16", "2027-01-20", [
          ["C", 0, { advance: false }],
          ["A", 3, { advance: true }],
        ]),
        {
          ...game("0", "final", "2026-05-08", [
            ["X", 1],
            ["Y", 0],
          ]),
          season: { slug: "final", year: 2025 },
        },
      ],
      2026,
    );
    expect(rounds.map((round) => round.name)).toEqual(["round-of-32", "round-of-16"]);
    expect(rounds[0].ties[0]).toMatchObject({ winner: 0, sides: [{ penalties: 3 }, { penalties: 2 }] });
    expect(rounds[1].ties).toHaveLength(1);
    expect(rounds[1].ties[0]).toMatchObject({
      winner: 0,
      sides: [
        { name: "A", goals: 4 },
        { name: "C", goals: 2 },
      ],
    });
    const { earlier, road } = cupRoad(rounds);
    expect(earlier.map((round) => round.name)).toEqual(["round-of-32"]);
    expect(road.map((round) => [round.name, round.open])).toEqual([
      ["round-of-16", 7],
      ["quarterfinals", 4],
      ["semifinals", 2],
      ["final", 1],
    ]);
  });

  test("a cup is read by year, a continental knock-out by month, a league not at all", () => {
    const board = (label: string, startDate: string): CupBoard => ({
      leagues: [
        {
          season: { year: 2026, startDate: "2026-07-01T04:00Z", endDate: "2027-06-01T03:59Z" },
          calendar: [{ entries: [{ label, startDate }] }],
        },
      ],
    });
    const now = Date.UTC(2026, 11, 24);
    expect(cupDates(board("Round of 32", "2026-07-01T07:00Z"), now)).toEqual(["2026", "2027"]);
    expect(cupDates(board("Rd of 16", "2027-02-19T08:00Z"), now)).toEqual(["202702"]);
    expect(cupDates({ leagues: [{ calendar: ["2026-08-13T07:00Z"] }] }, now)).toEqual([]);
  });
});

describe("the round of a league game", () => {
  const game = (id: string, date: string, home: string, away: string) =>
    ({
      id,
      date,
      competitions: [{ competitors: [home, away].map((team) => ({ team: { id: team, displayName: team } })) }],
    }) as unknown as CupEvent;

  test("every team plays once in it, in the game nearest to this one", () => {
    const events = [
      game("before", "2026-12-20T17:00Z", "1", "3"),
      game("mine", "2026-12-24T17:00Z", "1", "2"),
      game("same", "2026-12-25T17:00Z", "3", "4"),
      game("next", "2026-12-29T17:00Z", "2", "4"),
      game("far", "2027-01-05T17:00Z", "5", "6"),
    ];
    expect(roundAround(events, { id: "mine", date: "2026-12-24T17:00Z" }).map(({ id }) => id)).toEqual([
      "mine",
      "same",
    ]);
  });

  test("a game moved to a day of its own stands alone", () => {
    const events = [game("old", "2026-12-07T17:00Z", "3", "4"), game("mine", "2026-12-27T16:00Z", "1", "2")];
    expect(roundAround(events, { id: "mine", date: "2026-12-27T16:00Z" })).toHaveLength(1);
  });

  test("near the end of a month the next one is read too", () => {
    expect(roundMonths("2026-12-15T17:00Z")).toEqual(["202612"]);
    expect(roundMonths("2026-12-30T17:00Z")).toEqual(["202612", "202701"]);
    expect(roundMonths("2027-01-02T17:00Z")).toEqual(["202612", "202701"]);
  });
});
