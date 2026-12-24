/** What a player did in one game, by ESPN's names. */
export type PlayerNumbers = Readonly<Record<string, number | undefined>>;

const SHORTEST = 10;
const between = (low: number, value: number, high: number) => Math.max(low, Math.min(high, value));

/**
 * A mark out of ten from the numbers of one game; 6 is an ordinary one. No open source gives ready marks, so this is
 * ours: goals and what led to them weigh most, then passing, winning the ball, cards, and for the back line and the
 * goalkeeper what was let in. Leagues with fewer numbers (tackles without duels) come out on the same scale.
 */
export const ratingFrom = (position: string, numbers: PlayerNumbers): number | undefined => {
  const of = (name: string) => numbers[name] ?? 0;
  if (of("minutes") < SHORTEST) {
    return undefined;
  }
  const keeper = position === "G";
  const back = /^(CD|CB|LB|RB|LWB|RWB|SW|D)(-|$)/.test(position);
  const passes = of("totalPasses");
  const conceded = of("goalsConceded");
  let mark = 6;
  mark += of("totalGoals") + of("goalAssists") * 0.7;
  mark += Math.max(0, of("shotsOnTarget") - of("totalGoals")) * 0.15 - of("shotsOffTarget") * 0.05;
  mark += between(0, (of("shotAssists") - of("goalAssists")) * 0.1, 0.5);
  mark += passes >= 8 ? (of("passPct") - 0.78) * 2 * Math.min(1, passes / 30) : 0;
  mark += Math.min(0.6, of("accuratePasses") * 0.008);
  // "inneffectiveTackles" is ESPN's own spelling.
  mark += of("effectiveTackles") * 0.12 - of("inneffectiveTackles") * 0.05 + of("interceptions") * 0.12;
  mark += Math.min(0.4, of("totalClearance") * 0.06) + of("wonContest") * 0.08;
  mark += between(-0.4, (of("duelsWon") - of("duelsLost")) * 0.05, 0.4);
  mark += of("foulsSuffered") * 0.04 - of("foulsCommitted") * 0.07;
  mark -= of("yellowCards") * 0.3 + of("redCards") * 1.5 + of("ownGoals") + of("penaltyKickConceded") * 0.6;
  mark += keeper ? of("saves") * 0.3 : 0;
  mark -= conceded * ((keeper && 0.3) || (back && 0.22) || 0.06);
  mark += !conceded && of("minutes") >= 60 ? (keeper && 0.6) || (back && 0.45) || 0.1 : 0;
  mark += between(-3, of("goalDifference"), 3) * 0.1;
  return Math.round(between(3, mark, 10) * 10) / 10;
};

export const ratingLevel = (mark: number) =>
  (mark >= 7.5 && "high") || (mark >= 6.5 && "good") || (mark >= 5.5 && "fair") || "low";
