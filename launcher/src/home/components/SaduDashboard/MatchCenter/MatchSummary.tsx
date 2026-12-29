import { useTranslation } from "../../../../shared/i18n/useTranslation";
import { Wait } from "../../../../shared/mark/Wait";
import type { Team } from "../dashboardData";
import { teamName } from "../names";
import { TeamBadge } from "../TeamBadge";

import { Lines } from "./Lines";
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
import { Stop } from "./Stop";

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

/**
 * Before kick-off: how both teams have been doing, only to be read. Afterwards: one list of what happened, and beside
 * it the numbers, which the remote does not stop at.
 */
export const MatchSummary = ({
  report,
  home,
  away,
  table,
  started,
  ended,
  onPlayer,
}: {
  away?: Team;
  ended: boolean;
  home?: Team;
  onPlayer(moment: Moment): void;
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
          const form = formOf(report, team?.team.id, team?.team.displayName);
          return (
            <section class={styles.panel} key={team?.team.id}>
              <h3>
                {team && teamName(team.team.displayName, team.team.id)}
                {row && <small>{t("sadu.rankPoints", { rank: row.rank, points: row.points })}</small>}
              </h3>
              <p>{t("sadu.form")}</p>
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
              {!form.length &&
                (report ? (
                  <p class={styles.note}>—</p>
                ) : (
                  <Wait class={styles.note}>{t("sadu.centerLoading")}</Wait>
                ))}
            </section>
          );
        })}
      </div>
    );
  }
  const moments = momentsOf(report);
  const stats = statsOf(report, home?.team.id, away?.team.id);
  // Some cups come with a result and nothing else.
  if (report && ended && !moments.length && !stats.length) {
    return <p class={styles.note}>{t("sadu.noDetails")}</p>;
  }
  return (
    <div class={styles.columns}>
      <Lines>
        {moments.map((moment) => (
          <Stop class={styles.moment} key={moment.id} onPress={() => onPlayer(moment)}>
            <b dir="ltr">{moment.minute}</b>
            <TeamBadge team={(moment.teamId === away?.team.id ? away : home) ?? { team: { displayName: "" } }} />
            <span dir="ltr">{moment.player}</span>
            {moment.kind in NOTES && <small>{t(NOTES[moment.kind as keyof typeof NOTES])}</small>}
            <i data-kind={moment.kind} />
          </Stop>
        ))}
        {!moments.length &&
          (report ? (
            <p class={styles.note}>{t("sadu.noMoments")}</p>
          ) : (
            <Wait class={styles.note}>{t("sadu.centerLoading")}</Wait>
          ))}
      </Lines>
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
