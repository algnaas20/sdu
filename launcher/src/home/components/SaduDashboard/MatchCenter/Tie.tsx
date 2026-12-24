import { formatShortDate, formatTime, type Match } from "../dashboardData";
import { teamName } from "../names";
import { TeamBadge } from "../TeamBadge";

import styles from "./MatchCenter.module.css";
import type { CupTie } from "./matchReport";
import { Stop } from "./Stop";

/** Two teams and their goals; the one that went out is dimmed. */
export const Tie = ({
  tie,
  teamIds,
  onOpen,
}: {
  onOpen(match: Match): void;
  teamIds: readonly (string | undefined)[];
  tie: CupTie;
}) => (
  <Stop
    onPress={() => onOpen(tie.match)}
    class={styles.tie}
    data-own={tie.sides.some((side) => side.id && teamIds.includes(side.id)) ? "true" : undefined}
    data-live={tie.live ? "true" : undefined}
  >
    <div>
      {tie.sides.map((side, index) => (
        <span key={side.id ?? index} data-out={tie.winner !== undefined && tie.winner !== index ? "true" : undefined}>
          <TeamBadge team={{ team: { id: side.id, displayName: side.name, logo: side.logo } }} />
          <strong>{teamName(side.name, side.id)}</strong>
          {side.goals !== undefined && (
            <b>
              {side.goals}
              {side.penalties !== undefined && <small>({side.penalties})</small>}
            </b>
          )}
        </span>
      ))}
    </div>
    {!tie.over && !tie.live && (
      <time>
        <span>{formatShortDate(tie.date)}</span>
        <span>{formatTime(tie.date)}</span>
      </time>
    )}
  </Stop>
);
