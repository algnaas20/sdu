import { useLayoutEffect } from "preact/hooks";

import { useTranslation } from "../../../../shared/i18n/useTranslation";
import { Wait } from "../../../../shared/mark/Wait";
import type { Match } from "../dashboardData";
import { teamName } from "../names";
import { TeamBadge } from "../TeamBadge";

import { Choices } from "./Choices";
import { GameRow } from "./GameRow";
import { Lines } from "./Lines";
import styles from "./MatchCenter.module.css";
import type { TableRow } from "./matchReport";
import type { TeamRef } from "./opened";
import { type Choices as ChoiceMemory, useChoice } from "./useChoice";
import { useComing, useResults } from "./useMatchCenter";

/** A team's games in one list: the coming ones first, the past ones a press away, each of them to be opened. */
export const TeamGames = ({
  choices,
  team,
  row,
  wanted = true,
  onOpen,
  onReady,
}: {
  choices: ChoiceMemory;
  onOpen(match: Match): void;
  /** A list has arrived: there is something to stand on. */
  onReady(): void;
  row?: TableRow;
  team: TeamRef;
  wanted?: boolean;
}) => {
  const { t } = useTranslation();
  const [kind, setKind] = useChoice<"coming" | "past">(choices, "team " + team.id, "coming");
  const id = (wanted && Number(team.id)) || undefined;
  const results = useResults(id);
  const coming = useComing(id);
  useLayoutEffect(() => {
    onReady();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- told once for each list
  }, [results?.value, coming?.value]);
  const answer = kind === "past" ? results : coming;
  const games = kind === "past" ? [...(results?.value ?? [])].reverse() : (coming?.value ?? []);
  return (
    <>
      <div class={styles.pageHead}>
        <TeamBadge team={{ team: { id: team.id, displayName: team.name, logo: team.logo } }} />
        <strong>{teamName(team.name, team.id)}</strong>
        {row && <span>{t("sadu.rankPoints", { rank: row.rank, points: row.points })}</span>}
      </div>
      <Choices<"coming" | "past">
        value={kind}
        onChoose={setKind}
        options={[
          { value: "coming", label: t("sadu.nextGames") },
          { value: "past", label: t("sadu.lastGames") },
        ]}
      />
      <Lines key={kind}>
        {games.map((match) => (
          <GameRow key={match.id} match={match} own={team.id} onOpen={onOpen} />
        ))}
        {!games.length &&
          (answer?.value || answer?.failed ? (
            <p class={styles.note}>{t(answer.value ? "sadu.noGames" : "sadu.matchesOffline")}</p>
          ) : (
            <Wait class={styles.note}>{t("sadu.centerLoading")}</Wait>
          ))}
      </Lines>
    </>
  );
};
