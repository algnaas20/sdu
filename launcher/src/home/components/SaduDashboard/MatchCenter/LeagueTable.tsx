import { useLayoutEffect, useRef } from "preact/hooks";

import { useTranslation } from "../../../../shared/i18n/useTranslation";
import type { Match } from "../dashboardData";
import { teamName } from "../names";
import { TeamBadge } from "../TeamBadge";

import styles from "./MatchCenter.module.css";
import type { CupTie, TableRow } from "./matchReport";
import { Stop } from "./Stop";
import { Tie } from "./Tie";

const ROUND_GAMES = 6;
const COLUMNS = ["played", "won", "drawn", "lost"] as const;
const HEADS = {
  played: "sadu.tablePlayed",
  won: "sadu.tableWon",
  drawn: "sadu.tableDrawn",
  lost: "sadu.tableLost",
} as const;

/** The whole table at once, both teams lit, beside the games of the current round. */
export const LeagueTable = ({
  rows,
  round,
  teamIds,
  onMatch,
  onTeam,
}: {
  onMatch(match: Match): void;
  onTeam(row: TableRow): void;
  round: readonly CupTie[];
  rows: readonly TableRow[];
  teamIds: readonly (string | undefined)[];
}) => {
  const { t } = useTranslation();
  const list = useRef<HTMLDivElement>(null);
  // A league longer than the page opens where the two teams are.
  useLayoutEffect(() => {
    const own = list.current?.querySelector<HTMLElement>("[data-own]");
    if (list.current && own) {
      list.current.scrollTop = own.offsetTop - list.current.clientHeight / 2;
    }
  }, []);
  return (
    <div class={styles.tablePage}>
      <section class={styles.table} data-short={rows.length < 9 ? "true" : undefined}>
        <div class={styles.tableHead}>
          <span />
          <span />
          <span>{t("sadu.tableTeam")}</span>
          {COLUMNS.map((name) => (
            <span key={name}>{t(HEADS[name])}</span>
          ))}
          <span>{t("sadu.tableDiff")}</span>
          <span>{t("sadu.tablePoints")}</span>
        </div>
        <div ref={list} class={styles.tableRows} data-scroll>
          {rows.map((row) => (
            <Stop
              key={row.id}
              class={styles.tableRow}
              data-own={teamIds.includes(row.id) ? "true" : undefined}
              onPress={() => onTeam(row)}
            >
              <b>{row.rank}</b>
              <TeamBadge team={{ team: { id: row.id, displayName: row.name } }} />
              <strong>{teamName(row.name, row.id)}</strong>
              {COLUMNS.map((name) => (
                <span key={name}>{row[name]}</span>
              ))}
              <span dir="ltr">{(row.difference > 0 ? "+" : "") + row.difference}</span>
              <b>{row.points}</b>
            </Stop>
          ))}
        </div>
      </section>
      {round.length > 0 && (
        <section class={styles.round}>
          <h3>{t("sadu.roundGames")}</h3>
          {round.slice(0, ROUND_GAMES).map((tie) => (
            <Tie key={tie.id} tie={tie} teamIds={teamIds} onOpen={onMatch} />
          ))}
        </section>
      )}
    </div>
  );
};
