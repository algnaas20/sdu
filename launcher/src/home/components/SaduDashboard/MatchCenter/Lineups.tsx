import { useTranslation } from "../../../../shared/i18n/useTranslation";
import { saduLanguage } from "../saduLanguage";

import styles from "./MatchCenter.module.css";
import type { Lineup, PitchPlayer } from "./matchReport";
import { Stop } from "./Stop";

const player = (entry: PitchPlayer, onOpen: () => void, place?: { left: string; top: string }) => (
  <Stop
    class={place ? styles.player : styles.substitute}
    style={place}
    key={entry.number + entry.name}
    onPress={onOpen}
  >
    <b>
      {entry.number}
      {entry.card && <i data-card={entry.card} />}
      {entry.goals > 0 && <em>{entry.goals > 1 ? entry.goals : ""}</em>}
    </b>
    <span dir="ltr">{entry.name}</span>
    {entry.swap && !place && <small dir="ltr">{entry.swap}</small>}
  </Stop>
);

/**
 * Both teams stand on the same five rows, whatever their formation, so that left and right run straight across the
 * pitch: one player in the middle, two between, three with the wings, four without the middle.
 */
const ROWS: Readonly<Record<number, readonly number[]>> = { 1: [2], 2: [1, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4] };
const rowOf = (index: number, count: number) => ROWS[count]?.[index] ?? (index * 4) / Math.max(1, count - 1);

/** Both teams on one pitch, the home team on the reading side, facing each other. */
export const Lineups = ({
  home,
  away,
  loading,
  onPlayer,
}: {
  away?: Lineup;
  home?: Lineup;
  loading: boolean;
  onPlayer(player: PitchPlayer, side: "away" | "home"): void;
}) => {
  const { t } = useTranslation();
  if (!home || !away) {
    return <p class={styles.note}>{t(loading ? "sadu.centerLoading" : "sadu.lineupSoon")}</p>;
  }
  const homeOnRight = saduLanguage() === "ar";
  const half = (lineup: Lineup, side: "away" | "home") => {
    const onRight = (side === "home") === homeOnRight;
    return lineup.lines.map((line, depth) => {
      const deep = 5 + (depth / Math.max(1, lineup.lines.length - 1)) * 39;
      return line.map((entry, index) => {
        const across = rowOf(index, line.length) * 20 + 10;
        // A team attacking to the left has its own left side at the bottom.
        return player(entry, () => onPlayer(entry, side), {
          left: (onRight ? 100 - deep : deep) + "%",
          top: (onRight ? 100 - across : across) + "%",
        });
      });
    });
  };
  return (
    <>
      <div class={styles.pitch} dir="ltr" data-list>
        <i />
        <u />
        {half(home, "home")}
        {half(away, "away")}
        <strong data-corner={homeOnRight ? "right" : "left"}>{home.formation}</strong>
        <strong data-corner={homeOnRight ? "left" : "right"}>{away.formation}</strong>
      </div>
      <div class={styles.bench} data-list>
        {[home, away].map((lineup, index) => (
          <div key={index}>
            <small>{lineup.substitutes.length > 0 && t("sadu.cameOn")}</small>
            {lineup.substitutes.map((entry) => player(entry, () => onPlayer(entry, index ? "away" : "home")))}
          </div>
        ))}
      </div>
    </>
  );
};
