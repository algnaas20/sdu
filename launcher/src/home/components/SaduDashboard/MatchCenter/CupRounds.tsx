import { useTranslation } from "../../../../shared/i18n/useTranslation";
import { Wait } from "../../../../shared/mark/Wait";
import type { Match } from "../dashboardData";
import { teamName } from "../names";

import { Choices } from "./Choices";
import { Lines } from "./Lines";
import styles from "./MatchCenter.module.css";
import { cupRoad, type CupRound } from "./matchReport";
import { TieRow } from "./TieRow";
import { type Choices as ChoiceMemory, useChoice } from "./useChoice";

const ROUND_NAMES: readonly (readonly [RegExp, Parameters<ReturnType<typeof useTranslation>["t"]>[0]])[] = [
  [/-64$/, "sadu.round64"],
  [/-32$/, "sadu.round32"],
  [/-16$/, "sadu.round16"],
  [/^quarter/, "sadu.roundQuarter"],
  [/^semi/, "sadu.roundSemi"],
  [/^final/, "sadu.roundFinal"],
  [/play-?off/, "sadu.roundPlayoff"],
];
const NOTES = { failed: "sadu.centerFailed", ready: "sadu.roundsNotDrawn" } as const;

/** The knock-out rounds, one at a time, opened at the one being played. Whoever went out is dimmed. */
export const CupRounds = ({
  choices,
  rounds,
  teamIds,
  state,
  onMatch,
}: {
  choices: ChoiceMemory;
  onMatch(match: Match): void;
  rounds: readonly CupRound[];
  state: "failed" | "loading" | "ready";
  teamIds: readonly string[];
}) => {
  const { t } = useTranslation();
  const [picked, setPicked] = useChoice<string>(choices, "cup", "");
  const { earlier, road } = cupRoad(rounds);
  const all = [...earlier.map((round) => ({ ...round, open: 0 })), ...road];
  if (state === "loading") {
    return <Wait class={styles.note}>{t("sadu.centerLoading")}</Wait>;
  }
  if (state !== "ready" || !all.length) {
    return <p class={styles.note}>{t(NOTES[state])}</p>;
  }
  const drawn = all.filter((round) => round.ties.length);
  const current = drawn.find((round) => round.ties.some((tie) => !tie.over)) ?? drawn[drawn.length - 1] ?? all[0];
  const round = all.find((entry) => entry.name === picked) ?? current;
  const last = round.name.startsWith("final") ? round.ties[0] : undefined;
  const champion = last?.winner === undefined ? undefined : last.sides[last.winner];
  return (
    <>
      <Choices
        value={round.name}
        onChoose={setPicked}
        options={all.map(({ name }) => {
          const known = ROUND_NAMES.find(([pattern]) => pattern.test(name));
          return { value: name, label: known ? t(known[1]) : name };
        })}
      />
      <Lines key={round.name}>
        {round.ties.map((tie) => (
          <TieRow key={tie.id} tie={tie} teamIds={teamIds} onOpen={onMatch} />
        ))}
        {Array.from({ length: round.open }, (_, index) => (
          <div key={index} class={styles.open}>
            {t("sadu.notDrawn")}
          </div>
        ))}
        {champion && (
          <p class={styles.champion}>
            {t("sadu.champion")}: <strong>{teamName(champion.name, champion.id)}</strong>
          </p>
        )}
      </Lines>
    </>
  );
};
