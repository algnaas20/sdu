import { useTranslation } from "../../../../shared/i18n/useTranslation";
import type { Match } from "../dashboardData";
import { teamName } from "../names";

import styles from "./MatchCenter.module.css";
import type { cupRoad, CupRound } from "./matchReport";
import { Stop } from "./Stop";
import { Tie } from "./Tie";

const ROUND_NAMES: readonly (readonly [RegExp, Parameters<ReturnType<typeof useTranslation>["t"]>[0]])[] = [
  [/-64$/, "sadu.round64"],
  [/-32$/, "sadu.round32"],
  [/-16$/, "sadu.round16"],
  [/^quarter/, "sadu.roundQuarter"],
  [/^semi/, "sadu.roundSemi"],
  [/^final/, "sadu.roundFinal"],
  [/play-?off/, "sadu.roundPlayoff"],
];

const NOTES = { failed: "sadu.centerFailed", loading: "sadu.centerLoading", ready: "sadu.roundsNotDrawn" } as const;

/** The road to the final, or one earlier round by itself. Whoever went out is dimmed; the rest are still in. */
export const CupRounds = ({
  earlier,
  road,
  teamIds,
  state,
  onMatch,
  onPage,
  page,
  pages,
}: {
  earlier?: CupRound;
  onMatch(match: Match): void;
  onPage(page: number): void;
  page: number;
  pages: number;
  road: ReturnType<typeof cupRoad>["road"];
  state: "failed" | "loading" | "ready";
  teamIds: readonly string[];
}) => {
  const { t } = useTranslation();
  const roundName = (name: string) => {
    const known = ROUND_NAMES.find(([pattern]) => pattern.test(name));
    return known ? t(known[1]) : name;
  };
  if (state !== "ready" || (!earlier && !road.length)) {
    return <p class={styles.note}>{t(NOTES[state])}</p>;
  }
  const title = earlier ? roundName(earlier.name) : t("sadu.roadToFinal");
  // The rounds before the last sixteen have a page each, turned with a press.
  const turner = pages > 1 && (
    <div class={styles.turner}>
      {page > 0 ? <Stop onPress={() => onPage(page - 1)}>{t("sadu.roundBefore")}</Stop> : <i />}
      <h3>{title}</h3>
      {page < pages - 1 ? <Stop onPress={() => onPage(page + 1)}>{t("sadu.roundAfter")}</Stop> : <i />}
    </div>
  );
  if (earlier) {
    return (
      <>
        {turner || <h3 class={styles.roundTitle}>{title}</h3>}
        <div class={styles.earlier} data-list>
          {earlier.ties.map((tie) => (
            <Tie key={tie.id} tie={tie} teamIds={teamIds} onOpen={onMatch} />
          ))}
        </div>
      </>
    );
  }
  const last = road[road.length - 1].ties[0];
  const champion = last?.winner === undefined ? undefined : last.sides[last.winner];
  return (
    <>
      {turner}
      <div class={styles.road} data-turned={turner ? "true" : undefined}>
        {road.map((round) => (
          <section key={round.name}>
            <h3>{roundName(round.name)}</h3>
            <div>
              {round.ties.map((tie) => (
                <Tie key={tie.id} tie={tie} teamIds={teamIds} onOpen={onMatch} />
              ))}
              {Array.from({ length: round.open }, (_, index) => (
                <div key={index} class={styles.open}>
                  {t("sadu.notDrawn")}
                </div>
              ))}
              {champion && round.name === "final" && (
                <p class={styles.champion}>
                  <small>{t("sadu.champion")}</small>
                  {teamName(champion.name, champion.id)}
                </p>
              )}
            </div>
          </section>
        ))}
      </div>
    </>
  );
};
