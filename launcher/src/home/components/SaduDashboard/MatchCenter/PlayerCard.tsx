import { useTranslation } from "../../../../shared/i18n/useTranslation";
import { teamName } from "../names";
import { byLanguage } from "../saduLanguage";
import { TeamBadge } from "../TeamBadge";

import { Mark } from "./Mark";
import styles from "./MatchCenter.module.css";
import type { PitchPlayer, Season } from "./matchReport";
import type { TeamRef } from "./opened";
import { Stop } from "./Stop";
import { type RatedGame, usePlayer, useRatings } from "./useMatchCenter";

const POSITIONS: readonly (readonly [RegExp, string, string])[] = [
  [/^G/, "حارس مرمى", "Goalkeeper"],
  [/^LB|^LWB/, "ظهير أيسر", "Left back"],
  [/^RB|^RWB/, "ظهير أيمن", "Right back"],
  [/^C?D(-|$)|^CB|^SW/, "قلب دفاع", "Centre back"],
  [/^DM/, "محور", "Defensive midfielder"],
  [/^AM-?L?R?$|^AM/, "صانع لعب", "Attacking midfielder"],
  [/^L(M|W|F)/, "جناح أيسر", "Left wing"],
  [/^R(M|W|F)/, "جناح أيمن", "Right wing"],
  [/^C?M(-|$)/, "وسط", "Midfielder"],
  [/^(C?F|S|ST)(-|$)/, "مهاجم", "Forward"],
];
const positionName = (short: string) => {
  const found = POSITIONS.find(([pattern]) => pattern.test(short));
  return found ? byLanguage(found[1], found[2]) : "";
};

const PLAYER_STATS = [
  ["totalGoals", "sadu.goals"],
  ["goalAssists", "sadu.assists"],
  ["totalShots", "sadu.statShots"],
  ["shotsOnTarget", "sadu.statOnTarget"],
  ["saves", "sadu.statSaves"],
  ["foulsCommitted", "sadu.statFouls"],
  ["foulsSuffered", "sadu.statFouled"],
  ["offsides", "sadu.statOffsides"],
  ["yellowCards", "sadu.yellowCards"],
  ["redCards", "sadu.redCards"],
] as const;
const CM_PER_INCH = 2.54;

/** A player by himself: who he is, what he did in this game, and his season where the league counts it. */
export const PlayerCard = ({
  name,
  id,
  player,
  season,
  team,
  league,
  rated,
  onTeam,
}: {
  id?: string;
  league?: string;
  name: string;
  onTeam(team: TeamRef): void;
  player?: PitchPlayer;
  rated?: RatedGame;
  season?: Season;
  team?: TeamRef;
}) => {
  const { t } = useTranslation();
  const facts = usePlayer(league, id);
  const rating = useRatings(rated, team?.id, player ? [player] : [])?.[id ?? ""];
  const line = [
    positionName(player?.position ?? ""),
    facts?.citizenship ? teamName(facts.citizenship) : "",
    facts?.age ? t("sadu.playerAge", { age: facts.age }) : "",
    facts?.height ? t("sadu.playerHeight", { height: Math.round(facts.height * CM_PER_INCH) }) : "",
  ].filter(Boolean);
  const game = PLAYER_STATS.filter(([key]) => player?.stats[key] !== undefined).filter(
    // A save is a goalkeeper's; a striker's list does without it.
    ([key]) => key !== "saves" || /^G/.test(player?.position ?? ""),
  );
  const seasonRows = [
    ["sadu.seasonMatches", season?.matches],
    ["sadu.goals", season?.goals],
    ["sadu.assists", season?.assists],
  ] as const;
  return (
    <div class={styles.playerPage}>
      <div class={styles.pageHead}>
        {player?.number && <b>{player.number}</b>}
        <strong dir="ltr">{player?.fullName || name}</strong>
        <span>{line.join(" · ")}</span>
        {team && (
          <Stop class={styles.teamLink} onPress={() => onTeam(team)}>
            <TeamBadge team={{ team: { id: team.id, displayName: team.name, logo: team.logo } }} />
            {teamName(team.name, team.id)}
          </Stop>
        )}
      </div>
      {rating !== undefined && (
        <p class={styles.mark}>
          {t("sadu.rating")} <Mark value={rating} /> <small>{t("sadu.ratingNote")}</small>
        </p>
      )}
      {season && (
        <div class={styles.numbers}>
          <h3>{t("sadu.thisSeason")}</h3>
          {seasonRows.map(
            ([label, value]) =>
              value !== undefined && (
                <div key={label}>
                  <b>{value}</b>
                  <span>{t(label)}</span>
                </div>
              ),
          )}
        </div>
      )}
      {game.length > 0 && (
        <div class={styles.numbers}>
          <h3>
            {t("sadu.thisGame")}
            {player?.swap && <small dir="ltr">{player.swap}</small>}
          </h3>
          {game.map(([key, label]) => (
            <div key={key}>
              <b>{player?.stats[key]}</b>
              <span>{t(label)}</span>
            </div>
          ))}
        </div>
      )}
      {!season && !game.length && rating === undefined && <p class={styles.note}>{t("sadu.noPlayerNumbers")}</p>}
    </div>
  );
};
