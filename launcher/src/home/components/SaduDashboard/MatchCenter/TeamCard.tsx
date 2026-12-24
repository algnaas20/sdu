import { useLayoutEffect } from "preact/hooks";

import { useTranslation } from "../../../../shared/i18n/useTranslation";
import type { Match } from "../dashboardData";
import { teamName } from "../names";
import { TeamBadge } from "../TeamBadge";

import { GameRow } from "./GameRow";
import styles from "./MatchCenter.module.css";
import type { TableRow } from "./matchReport";
import type { TeamRef } from "./opened";
import { useComing, useResults } from "./useMatchCenter";

/** A team by itself: where it stands, its last games and its next ones, each of them to be opened. */
export const TeamCard = ({
  team,
  row,
  onOpen,
  onReady,
}: {
  onOpen(match: Match): void;
  /** A list has arrived: there is something to stand on. */
  onReady(): void;
  row?: TableRow;
  team: TeamRef;
}) => {
  const { t } = useTranslation();
  const id = Number(team.id) || undefined;
  const results = useResults(id);
  const coming = useComing(id);
  useLayoutEffect(() => {
    onReady();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- told once for each list
  }, [results?.value, coming?.value]);
  const list = (games: readonly Match[] | undefined, failed: boolean | undefined) => {
    if (!games?.length) {
      return <p class={styles.note}>{t(games || failed ? "sadu.noGames" : "sadu.centerLoading")}</p>;
    }
    return games.map((match) => <GameRow key={match.id} match={match} own={team.id} onOpen={onOpen} />);
  };
  return (
    <div class={styles.cardPage}>
      <div class={styles.cardHead}>
        <TeamBadge team={{ team: { id: team.id, displayName: team.name, logo: team.logo } }} />
        <strong>{teamName(team.name, team.id)}</strong>
        {row && <span>{t("sadu.rankPoints", { rank: row.rank, points: row.points })}</span>}
      </div>
      <div class={styles.columns}>
        <section class={styles.panel}>
          <h3>{t("sadu.lastGames")}</h3>
          {list(results?.value && [...results.value].reverse(), results?.failed)}
        </section>
        <section class={styles.panel}>
          <h3>{t("sadu.nextGames")}</h3>
          {list(coming?.value, coming?.failed)}
        </section>
      </div>
    </div>
  );
};
