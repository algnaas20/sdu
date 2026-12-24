import { CalendarDays, MapPin, Trophy } from "lucide-preact";
import type { Ref } from "preact";
import { useImperativeHandle, useState } from "preact/hooks";

import type { SaduTeam } from "../../../../contracts/preferences";
import { useTranslation } from "../../../../shared/i18n/useTranslation";
import { Icon } from "../../../../shared/icons/Icon/Icon";
import {
  displayScore,
  formatDate,
  formatTime,
  type Match,
  matchLeague,
  matchState,
  matchTeams,
  type Team,
} from "../dashboardData";
import { teamName, venueName } from "../names";
import { saduLanguage } from "../saduLanguage";
import { TeamBadge } from "../TeamBadge";

import { CupRounds } from "./CupRounds";
import { LeagueTable } from "./LeagueTable";
import { Lineups } from "./Lineups";
import styles from "./MatchCenter.module.css";
import { cupRoad, lineupOf, tableFor } from "./matchReport";
import { MatchSummary } from "./MatchSummary";
import { Scorers } from "./Scorers";
import { leagueOf, useCup, useLeague, useReport, useResults, useScorers } from "./useMatchCenter";

const TAB_NAMES = {
  summary: "sadu.tabSummary",
  lineup: "sadu.tabLineup",
  table: "sadu.tabTable",
  cup: "sadu.tabCup",
  scorers: "sadu.tabScorers",
} as const;
type Tab = keyof typeof TAB_NAMES;

/**
 * The match sheet: one game at the top, and its pages below. Left and right turn the page, up and down go to the
 * team's earlier and later games, so nothing on it needs a pointer.
 */
export const MatchCenter = ({
  team,
  upcoming,
  first,
  keys,
  onClose,
}: {
  /** The game the card showed when it was opened. */
  first?: string;
  keys: Ref<(key: string) => void>;
  onClose(): void;
  team: SaduTeam;
  upcoming: readonly Match[];
}) => {
  const { t } = useTranslation();
  const [chosenId, setChosenId] = useState(first);
  const [wantedTab, setTab] = useState<Tab>("summary");
  const [cupPage, setCupPage] = useState<number>();
  const results = useResults(team.id) ?? [];
  const games = [...results.filter((past) => !upcoming.some((game) => game.id === past.id)), ...upcoming];
  const found = games.findIndex((game) => game.id === chosenId);
  const chosen = found >= 0 ? found : Math.max(0, games.length - upcoming.length);
  const match = games[chosen] as Match | undefined;
  const league = leagueOf(match);
  const report = useReport(match);
  const about = useLeague(league);
  const game = report?.header?.competitions?.[0];
  const teams = match ? matchTeams(game?.competitors.length ? { ...match, competitions: [game] } : match) : [];
  const [home, away] = teams as (Team | undefined)[];
  const table = tableFor(about?.value?.tables ?? [], [home?.team.id, away?.team.id]);
  const tabs: Tab[] = [
    "summary",
    "lineup",
    ...(table ? (["table"] as const) : []),
    ...(about?.value?.knockout ? (["cup"] as const) : []),
    // Friendlies have neither a table nor rounds, and no scorers worth a page.
    ...(table || about?.value?.knockout ? (["scorers"] as const) : []),
  ];
  const tab = tabs.includes(wantedTab) ? wantedTab : "summary";
  const cup = useCup(league, tab === "cup");
  const scorers = useScorers(league, tab === "scorers");
  const { earlier, road } = cupRoad(cup?.value ?? []);
  const pages = earlier.length + (road.length ? 1 : 0);
  const page = Math.min(cupPage ?? pages - 1, pages - 1);

  useImperativeHandle(keys, () => (key: string) => {
    const forward = saduLanguage() === "ar" ? "ArrowLeft" : "ArrowRight";
    if (key === "ArrowLeft" || key === "ArrowRight") {
      const next = tabs[tabs.indexOf(tab) + (key === forward ? 1 : -1)];
      if (next) {
        setTab(next);
      }
    } else if (key === "ArrowUp" || key === "ArrowDown") {
      const step = key === "ArrowDown" ? 1 : -1;
      if (tab === "cup" && pages > 1) {
        setCupPage(Math.max(0, Math.min(pages - 1, page + step)));
      } else if (games[chosen + step]) {
        setChosenId(games[chosen + step].id);
        setCupPage(undefined);
      }
    }
  });

  if (!match) {
    return <p class={styles.note}>{t("sadu.noFixture")}</p>;
  }
  const status = game?.status ?? matchState(match);
  const live = status?.type?.state === "in";
  const ended = status?.type?.state === "post";
  const venue = venueName(report?.gameInfo?.venue?.fullName ?? match.competitions[0]?.venue?.fullName ?? "");
  const clock =
    status?.type?.name === "STATUS_HALFTIME"
      ? t("sadu.halfTime")
      : t("sadu.matchMinute", { minute: status?.displayClock ?? "" });
  const side = (entry: Team | undefined) =>
    entry && (
      <div class={styles.side}>
        <TeamBadge team={entry} />
        <strong>{teamName(entry.team.displayName, entry.team.id)}</strong>
      </div>
    );
  const ids = [home?.team.id, away?.team.id] as const;
  const shootout = home?.shootoutScore !== undefined && away?.shootoutScore !== undefined;
  return (
    <>
      <div class={styles.head}>
        {side(home)}
        <div class={styles.score} data-live={live ? "true" : undefined}>
          {live || ended ? (
            <b>
              <bdi>{home && displayScore(home)}</bdi>
              {" – "}
              <bdi>{away && displayScore(away)}</bdi>
            </b>
          ) : (
            <b>{formatTime(match.date)}</b>
          )}
          {shootout && (
            <small>
              {t("sadu.shootout")} <bdi>{home.shootoutScore}</bdi>
              {" – "}
              <bdi>{away.shootoutScore}</bdi>
              {" · "}
            </small>
          )}
          <small>{(live && clock) || (ended ? t("sadu.elapsed") : formatDate(match.date))}</small>
        </div>
        {side(away)}
        <span class={styles.back} role="button" onClick={onClose}>
          {t("sadu.back")}
        </span>
      </div>
      <div class={styles.facts}>
        <span>
          <Icon icon={Trophy} />
          {matchLeague(match)}
        </span>
        {(live || ended) && (
          <span>
            <Icon icon={CalendarDays} />
            {formatDate(match.date)}
          </span>
        )}
        {venue && (
          <span>
            <Icon icon={MapPin} />
            {venue}
          </span>
        )}
      </div>
      <div class={styles.tabs} role="tablist">
        {tabs.map((name) => (
          <span key={name} role="tab" aria-selected={name === tab} data-match-tab={name} onClick={() => setTab(name)}>
            {t(TAB_NAMES[name])}
          </span>
        ))}
      </div>
      <div class={styles.page} data-match-page={tab}>
        {tab === "summary" && (
          <MatchSummary report={report} home={home} away={away} table={table} started={live || ended} ended={ended} />
        )}
        {tab === "lineup" && (
          <Lineups home={lineupOf(report, ids[0])} away={lineupOf(report, ids[1])} loading={!report} />
        )}
        {tab === "table" && table && <LeagueTable rows={table} teamIds={ids} round={about?.value?.round ?? []} />}
        {tab === "cup" && (
          <CupRounds
            earlier={page < earlier.length ? earlier[page] : undefined}
            road={road}
            teamIds={[String(team.id)]}
            state={(cup?.failed && "failed") || (cup?.value ? "ready" : "loading")}
          />
        )}
        {tab === "scorers" && <Scorers answer={scorers?.value} failed={scorers?.failed} teamIds={ids} />}
      </div>
      <div class={styles.foot}>
        <span>{t("sadu.keysHint")}</span>
        <span>
          {tab === "cup" && pages > 1
            ? t("sadu.keysCup")
            : t("sadu.matchOf", { index: chosen + 1, count: games.length })}
        </span>
      </div>
    </>
  );
};
