import { useTranslation } from "../../../../shared/i18n/useTranslation";
import { Wait } from "../../../../shared/mark/Wait";
import { teamName } from "../names";
import { TeamBadge } from "../TeamBadge";

import { Choices } from "./Choices";
import { Lines } from "./Lines";
import styles from "./MatchCenter.module.css";
import type { Scorer } from "./matchReport";
import { Stop } from "./Stop";
import { type Choices as ChoiceMemory, useChoice } from "./useChoice";

/** Ten best scorers, or the ten best at setting goals up. */
export const Scorers = ({
  choices,
  answer,
  failed,
  teamIds,
  onPlayer,
}: {
  answer?: { assists: Scorer[]; goals: Scorer[] };
  choices: ChoiceMemory;
  failed?: boolean;
  onPlayer(scorer: Scorer): void;
  teamIds: readonly (string | undefined)[];
}) => {
  const { t } = useTranslation();
  const [kind, setKind] = useChoice<"assists" | "goals">(choices, "scorers", "goals");
  if (!answer || !(answer.goals.length + answer.assists.length)) {
    return failed || answer ? (
      <p class={styles.note}>{t("sadu.centerFailed")}</p>
    ) : (
      <Wait class={styles.note}>{t("sadu.centerLoading")}</Wait>
    );
  }
  return (
    <>
      <Choices<"assists" | "goals">
        value={kind}
        onChoose={setKind}
        options={[
          { value: "goals", label: t("sadu.goals") },
          { value: "assists", label: t("sadu.assists") },
        ]}
      />
      <Lines key={kind}>
        {answer[kind].map((scorer, index) => (
          <Stop
            onPress={() => onPlayer(scorer)}
            class={styles.scorer}
            key={scorer.name}
            data-lit={scorer.teamId && teamIds.includes(scorer.teamId) ? "true" : undefined}
          >
            <small>{index + 1}</small>
            <TeamBadge team={{ team: { id: scorer.teamId, displayName: scorer.team ?? "" } }} />
            <strong dir="ltr">{scorer.name}</strong>
            <span>{scorer.team && teamName(scorer.team, scorer.teamId)}</span>
            <b>{scorer.count}</b>
          </Stop>
        ))}
      </Lines>
    </>
  );
};
