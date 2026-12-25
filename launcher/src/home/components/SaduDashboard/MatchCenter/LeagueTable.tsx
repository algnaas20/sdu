import { useLayoutEffect, useRef } from "preact/hooks";

import { useTranslation } from "../../../../shared/i18n/useTranslation";
import { teamName } from "../names";
import { TeamBadge } from "../TeamBadge";

import { Lines } from "./Lines";
import styles from "./MatchCenter.module.css";
import type { TableRow } from "./matchReport";
import { Stop } from "./Stop";

const COLUMNS = ["played", "won", "drawn", "lost"] as const;
const HEADS = {
  played: "sadu.tablePlayed",
  won: "sadu.tableWon",
  drawn: "sadu.tableDrawn",
  lost: "sadu.tableLost",
} as const;

/** The table of the league, both teams of the game lit, opened where his own team stands. */
export const LeagueTable = ({
  rows,
  ownId,
  teamIds,
  onTeam,
}: {
  onTeam(row: TableRow): void;
  ownId: string;
  rows: readonly TableRow[];
  teamIds: readonly (string | undefined)[];
}) => {
  const { t } = useTranslation();
  const list = useRef<HTMLDivElement>(null);
  const standing = rows.some((row) => row.id === ownId)
    ? ownId
    : teamIds.find((id) => rows.some((row) => row.id === id));
  useLayoutEffect(() => {
    const own = list.current?.querySelector<HTMLElement>("[data-own]");
    if (list.current && own) {
      list.current.scrollTop = own.offsetTop - list.current.clientHeight / 2;
    }
  }, []);
  return (
    <>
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
      <Lines list={list}>
        {rows.map((row) => (
          <Stop
            key={row.id}
            class={styles.tableRow}
            data-lit={teamIds.includes(row.id) ? "true" : undefined}
            data-own={row.id === standing ? "true" : undefined}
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
      </Lines>
    </>
  );
};
