import { useTranslation } from "../../../../shared/i18n/useTranslation";
import { Wait } from "../../../../shared/mark/Wait";
import type { Team } from "../dashboardData";
import { teamName } from "../names";
import { TeamBadge } from "../TeamBadge";

import { Choices } from "./Choices";
import { Mark } from "./Mark";
import styles from "./MatchCenter.module.css";
import type { Lineup, PitchPlayer } from "./matchReport";
import { Stop } from "./Stop";
import { type Choices as ChoiceMemory, useChoice } from "./useChoice";
import { type RatedGame, useRatings } from "./useMatchCenter";

/** One team at a time over the whole pitch, attack on top, names and marks on it; the other team is a press away. */
export const Lineups = ({
  choices,
  lineups,
  teams,
  first,
  game,
  loading,
  started,
  onPlayer,
}: {
  choices: ChoiceMemory;
  /** The side shown first: his own team. */
  first: "away" | "home";
  /** Where the marks come from; nothing before kick-off. */
  game?: RatedGame;
  lineups: Readonly<Record<"away" | "home", Lineup | undefined>>;
  loading: boolean;
  onPlayer(player: PitchPlayer, side: "away" | "home"): void;
  /** Kicked off already: a line-up that is not there will not come. */
  started: boolean;
  teams: Readonly<Record<"away" | "home", Team | undefined>>;
}) => {
  const { t } = useTranslation();
  const [side, setSide] = useChoice(choices, "lineup " + teams.home?.team.id + " " + teams.away?.team.id, first);
  const lineup = lineups[side];
  const ratings = useRatings(
    game,
    teams[side]?.team.id,
    lineup ? [...lineup.lines.reduce<PitchPlayer[]>((all, line) => [...all, ...line], []), ...lineup.substitutes] : [],
  );
  const missing = started ? "sadu.lineupNone" : "sadu.lineupSoon";
  if (!lineups.home && !lineups.away) {
    return loading ? (
      <Wait class={styles.note}>{t("sadu.centerLoading")}</Wait>
    ) : (
      <p class={styles.note}>{t(missing)}</p>
    );
  }
  const player = (entry: PitchPlayer, line: number) => {
    const rating = entry.id === undefined ? undefined : ratings?.[entry.id];
    return (
      <Stop
        class={styles.player}
        key={entry.number + entry.name}
        data-line={String(line)}
        onPress={() => onPlayer(entry, side)}
      >
        <b>
          {entry.number}
          {entry.card && <i data-card={entry.card} />}
          {entry.goals > 0 && <em>{entry.goals > 1 ? entry.goals : ""}</em>}
          {rating !== undefined && <Mark value={rating} />}
        </b>
        <span dir="ltr">{entry.name}</span>
      </Stop>
    );
  };
  const lines = [...(lineup?.lines ?? [])].reverse();
  return (
    <>
      <Choices<"away" | "home">
        value={side}
        onChoose={setSide}
        options={(["home", "away"] as const).map((value) => {
          const team = teams[value];
          return {
            value,
            label: team && (
              <>
                <TeamBadge team={team} />
                {teamName(team.team.displayName, team.team.id)}
              </>
            ),
          };
        })}
      />
      {lineup ? (
        <>
          <div class={styles.pitch} dir="ltr">
            <span class={styles.grass}>
              <i />
              <u />
            </span>
            {lineup.formation && <small>{lineup.formation}</small>}
            {lines.map((line, index) => (
              <div key={index}>{line.map((entry) => player(entry, index))}</div>
            ))}
          </div>
          {lineup.substitutes.length > 0 && (
            <div class={styles.bench}>
              <small>{t("sadu.cameOn")}</small>
              {lineup.substitutes.map((entry) => player(entry, lines.length))}
            </div>
          )}
        </>
      ) : (
        <p class={styles.note}>{t(missing)}</p>
      )}
    </>
  );
};
