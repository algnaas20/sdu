import { CalendarDays, MapPin, Shirt, Trophy, UserRound } from "lucide-preact";

import { useTranslation } from "../../../shared/i18n/useTranslation";
import { Icon } from "../../../shared/icons/Icon/Icon";

import {
  displayScore,
  formatDate,
  formatTime,
  type Match,
  matchLeague,
  matchState,
  matchTeams,
  useMatchReport,
} from "./dashboardData";
import { teamName, venueName } from "./names";
import styles from "./SaduDashboard.module.css";

const colorCode = (value: string | undefined) => {
  if (!value || !/^#?[\da-f]{6}$/i.test(value)) {
    return undefined;
  }
  return "#" + value.replace(/^#/, "");
};

import { TeamBadge } from "./TeamBadge";

export const MatchDetails = ({
  fixtures,
  chosen,
  onChoose,
}: {
  fixtures: Match[];
  chosen: number;
  onChoose(index: number): void;
}) => {
  const { t } = useTranslation();
  const current = fixtures[chosen];
  const report = useMatchReport(current);
  if (!current) {
    return <p>{t("sadu.noMatch")}</p>;
  }
  const headerGame = report?.header?.competitions?.[0];
  const teams = matchTeams(headerGame?.competitors?.length ? { ...current, competitions: [headerGame] } : current);
  const status = headerGame?.status ?? matchState(current);
  const live = status?.type?.state === "in";
  const ended = status?.type?.state === "post";
  const venue = venueName(report?.gameInfo?.venue?.fullName ?? current.competitions[0]?.venue?.fullName ?? "");
  const referee = report?.gameInfo?.officials?.[0]?.displayName;
  const league = matchLeague(current);
  const statusLabel = ended ? "sadu.elapsed" : "sadu.kickoff";
  const score = live || ended ? teams.map(displayScore).join("  –  ") : formatTime(current.date);
  const start = Math.max(0, Math.min(chosen - 1, fixtures.length - 3));
  return (
    <>
      <div class={styles.matchInfo}>
        {league && (
          <span>
            <Icon icon={Trophy} />
            {league}
          </span>
        )}
        <span>
          <Icon icon={CalendarDays} />
          {formatDate(current.date)}
        </span>
      </div>
      <div class={styles.fixtureDetail}>
        {teams.map((entry) => {
          const kit =
            report?.rosters?.find((side) => side.team.id && side.team.id === entry.team.id)?.uniform ?? entry.uniform;
          const kitPrimary = colorCode(kit?.color);
          const clubColor = colorCode(entry.team.color);
          return (
            <div class={styles.teamDetail} key={entry.team.displayName}>
              <TeamBadge team={entry} />
              <strong>{teamName(entry.team.displayName, entry.team.id)}</strong>
              {entry.homeAway && <span>{t(entry.homeAway === "home" ? "sadu.homeTeam" : "sadu.awayTeam")}</span>}
              {(kitPrimary || clubColor) && (
                <div class={styles.teamColors}>
                  {kitPrimary && <Icon icon={Shirt} style={{ color: kitPrimary }} />}
                  {!kitPrimary && clubColor && <i style={{ background: clubColor }} />}
                  <small>{t(kitPrimary ? "sadu.kitColor" : "sadu.clubColor")}</small>
                  {colorCode(kit?.alternateColor) && <i style={{ background: colorCode(kit?.alternateColor) }} />}
                </div>
              )}
            </div>
          );
        })}
        <div class={styles.kickoffDetail}>
          <span data-live={live ? "true" : undefined}>{t(live ? "sadu.live" : statusLabel)}</span>
          {/* A score reads left to right; a time keeps the direction of its own words. */}
          <strong dir={live || ended ? "ltr" : "auto"}>{score}</strong>
          {live && status?.displayClock && <small>{status.displayClock}</small>}
        </div>
      </div>
      {(venue || referee) && (
        <div class={styles.matchInfo}>
          {venue && (
            <span>
              <Icon icon={MapPin} />
              {venue}
            </span>
          )}
          {referee && (
            <span>
              <Icon icon={UserRound} />
              {referee}
            </span>
          )}
        </div>
      )}
      <div class={styles.fixturePicker}>
        {fixtures.slice(start, start + 3).map((fixture, index) => (
          <button key={fixture.id} aria-pressed={start + index === chosen} onClick={() => onChoose(start + index)}>
            <span>{formatDate(fixture.date)}</span>
            <b>
              {matchTeams(fixture)
                .map((entry) => teamName(entry.team.displayName, entry.team.id))
                .join(" · ")}
            </b>
          </button>
        ))}
      </div>
      <div class={styles.fixtureActions}>
        <button disabled={chosen === 0} onClick={() => onChoose(chosen - 1)}>
          {t("sadu.previous")}
        </button>
        <span>
          {chosen + 1} / {fixtures.length}
        </span>
        <button disabled={chosen >= fixtures.length - 1} onClick={() => onChoose(chosen + 1)}>
          {t("sadu.next")}
        </button>
      </div>
    </>
  );
};
