import { calledOff, displayScore, type Match, matchState, matchTeams, penaltiesOf, timeKnown } from "../dashboardData";
import { MatchKickoff } from "../MatchKickoff";
import { teamName } from "../names";
import { IDLE_WORDS, saduLanguage } from "../saduLanguage";

import styles from "./SaduIdleCard.module.css";

/** One line: the score of a game on or just over, else the next kick-off. */
export const IdleFixture = ({ match, now }: { match: Match; now: number }) => {
  const status = matchState(match);
  const [home, away] = matchTeams(match);
  const off = calledOff(match);
  const playing = status?.type?.state === "in" && !off;
  const scored = playing || (status?.type?.state === "post" && !off);
  const penalties = scored && !playing ? penaltiesOf(matchTeams(match)) : undefined;
  const breakTime = status?.type?.name === "STATUS_HALFTIME";
  const word = IDLE_WORDS[playing ? "live" : "ended"][saduLanguage()];
  return (
    <div class={styles.match} data-idle-match>
      <span class={styles.team}>{home && teamName(home.team.displayName, home.team.id)}</span>
      {scored ? (
        <b class={styles.score} data-idle-score>
          <bdi>{home && displayScore(home)}</bdi>
          {" – "}
          <bdi>{away && displayScore(away)}</bdi>
        </b>
      ) : (
        <i class={styles.gap}>–</i>
      )}
      <span class={styles.team}>{away && teamName(away.team.displayName, away.team.id)}</span>
      <small class={styles.when}>
        {off && IDLE_WORDS[off][saduLanguage()]}
        {penalties && (
          <span data-idle-penalties>
            {IDLE_WORDS.shootout[saduLanguage()]} <bdi>{penalties[0]}</bdi>
            {" – "}
            <bdi>{penalties[1]}</bdi>
          </span>
        )}
        {scored && !penalties && (
          <bdi dir={playing && !breakTime ? "ltr" : undefined}>
            {breakTime ? IDLE_WORDS.halfTime[saduLanguage()] : (playing && status?.displayClock) || word}
          </bdi>
        )}
        {!scored && !off && (
          <MatchKickoff date={match.date} hour={timeKnown(match)} now={now} active={false} layout="quiet" />
        )}
      </small>
    </div>
  );
};
