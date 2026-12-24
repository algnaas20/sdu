import { useTranslation } from "../../../../shared/i18n/useTranslation";
import { formatShortDate, formatTime, type Match, timeKnown } from "../dashboardData";
import { teamName } from "../names";
import { TeamBadge } from "../TeamBadge";

import styles from "./MatchCenter.module.css";
import type { CupTie } from "./matchReport";
import { Stop } from "./Stop";

/** One game on one line: a team on each side, the score or the time between them. */
export const TieRow = ({
  tie,
  teamIds,
  onOpen,
}: {
  onOpen(match: Match): void;
  teamIds: readonly (string | undefined)[];
  tie: CupTie;
}) => {
  const { t } = useTranslation();
  const side = (index: 0 | 1) => {
    const team = tie.sides[index];
    const out = tie.winner !== undefined && tie.winner !== index;
    return (
      <span key={index} data-side={index ? "away" : "home"} data-out={out ? "true" : undefined}>
        <strong>{teamName(team.name, team.id)}</strong>
        <TeamBadge team={{ team: { id: team.id, displayName: team.name, logo: team.logo } }} />
      </span>
    );
  };
  const [home, away] = tie.sides;
  return (
    <Stop
      onPress={() => onOpen(tie.match)}
      class={styles.tie}
      data-own={tie.sides.some((team) => team.id && teamIds.includes(team.id)) ? "true" : undefined}
      data-live={tie.live ? "true" : undefined}
    >
      {side(0)}
      {tie.over || tie.live ? (
        <b>
          <bdi>{home.goals}</bdi>
          {" – "}
          <bdi>{away.goals}</bdi>
          {home.penalties !== undefined && away.penalties !== undefined && (
            <small>
              (<bdi>{home.penalties}</bdi> – <bdi>{away.penalties}</bdi>)
            </small>
          )}
        </b>
      ) : (
        <time>
          <span>{formatShortDate(tie.date)}</span>
          {(tie.off || timeKnown(tie.match)) && <span>{tie.off ? t(`sadu.${tie.off}`) : formatTime(tie.date)}</span>}
        </time>
      )}
      {side(1)}
    </Stop>
  );
};
