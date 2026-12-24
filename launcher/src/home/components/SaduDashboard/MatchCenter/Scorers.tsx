import { useTranslation } from "../../../../shared/i18n/useTranslation";
import { teamName } from "../names";
import { TeamBadge } from "../TeamBadge";

import styles from "./MatchCenter.module.css";
import type { Scorer } from "./matchReport";
import { Stop } from "./Stop";

/** Ten best scorers and ten best at setting goals up. */
export const Scorers = ({
  answer,
  failed,
  teamIds,
  onPlayer,
}: {
  answer?: { assists: Scorer[]; goals: Scorer[] };
  failed?: boolean;
  onPlayer(scorer: Scorer): void;
  teamIds: readonly (string | undefined)[];
}) => {
  const { t } = useTranslation();
  if (!answer || !(answer.goals.length + answer.assists.length)) {
    return <p class={styles.note}>{t(failed || answer ? "sadu.centerFailed" : "sadu.centerLoading")}</p>;
  }
  return (
    <div class={styles.columns}>
      {(["goals", "assists"] as const).map((kind) => (
        <section class={styles.panel} key={kind}>
          <h3>{t(kind === "goals" ? "sadu.goals" : "sadu.assists")}</h3>
          {answer[kind].map((scorer, index) => (
            <Stop
              onPress={() => onPlayer(scorer)}
              class={styles.scorer}
              key={scorer.name}
              data-own={scorer.teamId && teamIds.includes(scorer.teamId) ? "true" : undefined}
            >
              <small>{index + 1}</small>
              <TeamBadge team={{ team: { id: scorer.teamId, displayName: scorer.team ?? "" } }} />
              <strong dir="ltr">{scorer.name}</strong>
              <span>{scorer.team && teamName(scorer.team, scorer.teamId)}</span>
              <b>{scorer.count}</b>
            </Stop>
          ))}
        </section>
      ))}
    </div>
  );
};
