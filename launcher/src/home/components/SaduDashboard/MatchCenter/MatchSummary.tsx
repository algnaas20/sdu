import { useTranslation } from "../../../../shared/i18n/useTranslation";
import type { Team } from "../dashboardData";
import { teamName } from "../names";

import styles from "./MatchCenter.module.css";
import {
  type CenterReport,
  formOf,
  type Moment,
  momentsOf,
  type StatName,
  statsOf,
  type TableRow,
} from "./matchReport";

const STAT_NAMES = {
  possessionPct: "sadu.statPossession",
  totalShots: "sadu.statShots",
  shotsOnTarget: "sadu.statOnTarget",
  wonCorners: "sadu.statCorners",
  passAccuracy: "sadu.statPasses",
  saves: "sadu.statSaves",
  foulsCommitted: "sadu.statFouls",
  offsides: "sadu.statOffsides",
} as const satisfies Record<StatName, string>;
const NOTES = { own: "sadu.own", penalty: "sadu.penaltyGoal", missed: "sadu.penaltyMissed" } as const;
const FORM = { W: "sadu.formW", D: "sadu.formD", L: "sadu.formL" } as const;
const SHOWN_MOMENTS = 11;
/** Goals and red cards stay when a wild game has more than the page can hold. */
const heavy = (moment: Moment) => moment.kind !== "yellow";

/** Before kick-off: how both teams have been doing. Afterwards: what happened, and the numbers. */
export const MatchSummary = ({
  report,
  home,
  away,
  table,
  started,
  ended,
}: {
  away?: Team;
  ended: boolean;
  home?: Team;
  report?: CenterReport;
  started: boolean;
  table?: readonly TableRow[];
}) => {
  const { t } = useTranslation();
  if (!started) {
    return (
      <div class={styles.columns}>
        {[home, away].map((team) => {
          const row = table?.find((entry) => entry.id === team?.team.id);
          const form = formOf(report, team?.team.id);
          return (
            <section class={styles.panel} key={team?.team.id}>
              <h3>
                {team && teamName(team.team.displayName, team.team.id)}
                {row && <small>{t("sadu.rankPoints", { rank: row.rank, points: row.points })}</small>}
              </h3>
              <p class={styles.formTitle}>{t("sadu.form")}</p>
              {form.map((game) => (
                <div class={styles.formRow} key={game.id}>
                  <i data-result={game.result}>{t(FORM[game.result])}</i>
                  <span>{teamName(game.opponent, game.opponentId)}</span>
                  {game.penalties && (
                    <small>
                      {t("sadu.shootout")} <bdi dir="ltr">{game.penalties}</bdi>
                    </small>
                  )}
                  <b dir="ltr">{game.score}</b>
                </div>
              ))}
              {!form.length && <p class={styles.note}>{report ? "—" : t("sadu.centerLoading")}</p>}
            </section>
          );
        })}
      </div>
    );
  }
  const moments = momentsOf(report);
  const listed = moments.length > SHOWN_MOMENTS ? moments.filter(heavy).slice(0, SHOWN_MOMENTS) : moments;
  const stats = statsOf(report, home?.team.id, away?.team.id);
  // Some cups come with a result and nothing else.
  if (report && ended && !moments.length && !stats.length) {
    return <p class={styles.note}>{t("sadu.noDetails")}</p>;
  }
  return (
    <div class={styles.columns}>
      <section class={styles.panel}>
        {listed.map((moment) => (
          <div class={styles.moment} key={moment.id} data-side={moment.teamId === away?.team.id ? "away" : "home"}>
            <span>
              <i data-kind={moment.kind} />
              {moment.player}
              {moment.kind in NOTES && <small>{t(NOTES[moment.kind as keyof typeof NOTES])}</small>}
            </span>
            <b dir="ltr">{moment.minute}</b>
          </div>
        ))}
        {!listed.length && <p class={styles.note}>{t(report ? "sadu.noMoments" : "sadu.centerLoading")}</p>}
      </section>
      <section class={styles.panel}>
        {stats.map((row) => {
          const unit = row.percent ? "%" : "";
          const total = row.home + row.away;
          return (
            <div class={styles.stat} key={row.name}>
              <b data-more={row.home > row.away ? "true" : undefined}>{row.home + unit}</b>
              <span>{t(STAT_NAMES[row.name])}</span>
              <b data-more={row.away > row.home ? "true" : undefined}>{row.away + unit}</b>
              <i>
                <u style={{ width: (total ? (row.home / total) * 100 : 50) + "%" }} />
              </i>
            </div>
          );
        })}
      </section>
    </div>
  );
};
