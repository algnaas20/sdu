import { displayScore, formatShortDate, formatTime, type Match, matchLeague, matchTeams } from "../dashboardData";
import { teamName } from "../names";
import { TeamBadge } from "../TeamBadge";

import styles from "./MatchCenter.module.css";
import { Stop } from "./Stop";

/** One game of a team's list, told from its side: whom it met and how it ended, or when it plays. */
export const GameRow = ({ match, own, onOpen }: { match: Match; onOpen(match: Match): void; own?: string }) => {
  const teams = matchTeams(match);
  const other = teams.find((team) => team.team.id !== own) ?? teams[1];
  const self = teams.find((team) => team.team.id === own);
  const over = match.competitions[0]?.status?.type?.state === "post";
  return (
    <Stop class={styles.gameRow} onPress={() => onOpen(match)}>
      {other && <TeamBadge team={other} />}
      <strong>{other && teamName(other.team.displayName, other.team.id)}</strong>
      <small>{matchLeague(match)}</small>
      {over && self && other ? (
        <b dir="ltr">
          {displayScore(self)} – {displayScore(other)}
        </b>
      ) : (
        <time>
          <span>{formatShortDate(match.date)}</span>
          <span>{formatTime(match.date)}</span>
        </time>
      )}
    </Stop>
  );
};
