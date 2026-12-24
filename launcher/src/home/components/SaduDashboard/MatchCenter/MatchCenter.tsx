import { CalendarDays, MapPin, Trophy } from "lucide-preact";
import type { Ref } from "preact";
import { useImperativeHandle, useLayoutEffect, useRef, useState } from "preact/hooks";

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
import { ANY_LEAGUE, cupRoad, lineupOf, playerOf, tableFor } from "./matchReport";
import { MatchSummary } from "./MatchSummary";
import type { Opened, TeamRef } from "./opened";
import { PlayerCard } from "./PlayerCard";
import { Scorers } from "./Scorers";
import { Stop } from "./Stop";
import { type Arrow, focusStop, inListBeside, nextBox, OPPOSITE, stopsIn } from "./stops";
import { TeamCard } from "./TeamCard";
import { leagueOf, useCup, useLeague, useReport, useResults, useScorers } from "./useMatchCenter";

const TAB_NAMES = {
  summary: "sadu.tabSummary",
  lineup: "sadu.tabLineup",
  table: "sadu.tabTable",
  cup: "sadu.tabCup",
  scorers: "sadu.tabScorers",
} as const;
type Tab = keyof typeof TAB_NAMES;

/** A game opened from a list on the sheet, and where to go back to. */
interface Visit {
  readonly match: Match;
  readonly opened?: Opened;
  readonly tab: Tab;
}

/**
 * The match sheet, a small app of its own: the game on top, its pages below. The arrows move over everything on it and
 * OK opens what they stand on: a player, a team, another game. Back returns one step, and from the first one closes.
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
  /** Takes a key of the remote; false when the sheet has nothing left to go back from. */
  keys: Ref<(key: string) => boolean>;
  onClose(): void;
  team: SaduTeam;
  upcoming: readonly Match[];
}) => {
  const { t } = useTranslation();
  const [chosenId, setChosenId] = useState(first);
  const [wantedTab, setTab] = useState<Tab>("summary");
  const [opened, setOpened] = useState<Opened>();
  const [visits, setVisits] = useState<readonly Visit[]>([]);
  const [cupPage, setCupPage] = useState<number>();
  const head = useRef<HTMLDivElement>(null);
  const details = useRef<HTMLDivElement>(null);
  /** What was pressed to open the details: the remote stands on it again when they close. */
  const pressed = useRef<HTMLElement | null>(null);
  /** The last step taken, for the way back. */
  const trail = useRef<{ back: Arrow; from: HTMLElement; to: HTMLElement }>();
  const results = useResults(team.id)?.value ?? [];
  const games = [...results.filter((past) => !upcoming.some((game) => game.id === past.id)), ...upcoming];
  const found = games.findIndex((game) => game.id === chosenId);
  const chosen = found >= 0 ? found : Math.max(0, games.length - upcoming.length);
  const visit = visits.length ? visits[visits.length - 1] : undefined;
  const match = visit?.match ?? games[chosen];
  const report = useReport(match);
  const league = leagueOf(match) === ANY_LEAGUE ? report?.header?.league?.slug : leagueOf(match);
  const about = useLeague(league);
  const game = report?.header?.competitions?.[0];
  const teams = match ? matchTeams(game?.competitors?.length ? { ...match, competitions: [game] } : match) : [];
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

  const selectedTab = () =>
    head.current?.parentElement?.querySelector<HTMLElement>("[data-match-tab][aria-selected=true]");
  const open = (next: Opened) => {
    if (!opened) {
      pressed.current = document.activeElement as HTMLElement | null;
    }
    setOpened(next);
  };
  const openMatch = (next: Match) => {
    if (next.id === match?.id) {
      setOpened(undefined);
      setTab("summary");
      return;
    }
    setVisits([...visits, { match: next, tab, opened }]);
    setOpened(undefined);
    setTab("summary");
    setCupPage(undefined);
  };
  const turnTo = (index: number) => {
    setChosenId(games[index].id);
    setOpened(undefined);
    setCupPage(undefined);
  };
  /** One step back; false when there is none. */
  const back = () => {
    if (opened) {
      setOpened(undefined);
      return true;
    }
    if (visit) {
      setVisits(visits.slice(0, -1));
      setTab(visit.tab);
      setOpened(visit.opened);
      return true;
    }
    return false;
  };

  /** Details just opened and their list is still on its way: the remote steps onto it unless he moves first. */
  const awaited = useRef(false);
  const enterDetails = () => {
    const inside = details.current && stopsIn(details.current)[0];
    if (awaited.current && inside) {
      awaited.current = false;
      focusStop(inside);
    }
  };
  // The remote stands on the tabs when the sheet opens or shows a game from a list, on the first stop of details that
  // open, and where it was when they close. Turning to the match before or after leaves it on that button.
  useLayoutEffect(() => {
    awaited.current = Boolean(opened);
    enterDetails();
    if (opened && !awaited.current) {
      return;
    }
    const before =
      !opened && pressed.current?.isConnected && pressed.current.offsetParent ? pressed.current : undefined;
    const next = before ?? selectedTab();
    if (next) {
      focusStop(next);
    }
    if (!opened) {
      pressed.current = null;
    }
  }, [opened, visits.length]);

  useImperativeHandle(keys, () => (key: string) => {
    const root = head.current?.parentElement;
    if (key === "Escape") {
      return back();
    }
    if (!root) {
      return true;
    }
    awaited.current = false;
    const active = document.activeElement as HTMLElement | null;
    // A tab that is not open any more (its page is still loading after a step back) is not a place to stand on.
    const lost = !active || !root.contains(active) || !active.hasAttribute("data-stop") || active.dataset.matchTab;
    const from = lost ? selectedTab() : active;
    if (key === "Enter") {
      from?.click();
      return true;
    }
    if (!from || !/^Arrow(Up|Down|Left|Right)$/.test(key)) {
      return true;
    }
    if (from.dataset.matchTab && (key === "ArrowLeft" || key === "ArrowRight")) {
      const forward = saduLanguage() === "ar" ? "ArrowLeft" : "ArrowRight";
      const next = tabs[tabs.indexOf(tab) + (key === forward ? 1 : -1)] as Tab | undefined;
      if (next) {
        setOpened(undefined);
        pressed.current = null;
        setTab(next);
        const button = root.querySelector<HTMLElement>(`[data-match-tab="${next}"]`);
        if (button) {
          focusStop(button);
        }
      }
      return true;
    }
    const stops = stopsIn(root).filter((stop) => stop !== from);
    const next = nextBox(
      from.getBoundingClientRect(),
      stops.map((stop) => stop.getBoundingClientRect()),
      key as Arrow,
      (index) => inListBeside(from, stops[index], key as Arrow),
    );
    // Turning round leads back to where he came from, also where the two lists do not line up.
    const last = trail.current;
    const before = last?.to === from && last.back === key && stopsIn(root).includes(last.from) ? last.from : undefined;
    const found = next === undefined ? undefined : stops[next];
    // The row of tabs is entered at the page that is open, not at the tab that happens to be nearest.
    const to = before ?? (found?.dataset.matchTab ? (selectedTab() ?? found) : found);
    if (to) {
      trail.current = { from, to, back: OPPOSITE[key as Arrow] };
      focusStop(to);
    }
    return true;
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
  const refOf = (entry: Team): TeamRef => ({
    id: entry.team.id,
    name: entry.team.displayName,
    logo: entry.team.logo,
  });
  const openTeam = (next: TeamRef) => open({ kind: "team", team: next });
  const sideRef = (which: "away" | "home") => {
    const entry = which === "home" ? home : away;
    return entry && refOf(entry);
  };
  const side = (entry: Team | undefined) =>
    entry && (
      <Stop class={styles.side} onPress={() => openTeam(refOf(entry))}>
        <TeamBadge team={entry} />
        <strong>{teamName(entry.team.displayName, entry.team.id)}</strong>
      </Stop>
    );
  const ids = [home?.team.id, away?.team.id] as const;
  const shootout = home?.shootoutScore !== undefined && away?.shootoutScore !== undefined;
  return (
    <>
      <div ref={head} class={styles.head}>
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
        <Stop class={styles.back} onPress={() => back() || onClose()}>
          {t("sadu.back")}
        </Stop>
      </div>
      <div class={styles.facts}>
        {!visit && chosen > 0 && (
          <Stop class={styles.turn} data-side="before" onPress={() => turnTo(chosen - 1)}>
            {t("sadu.matchBefore")}
          </Stop>
        )}
        <span>
          <Icon icon={Trophy} />
          {matchLeague(
            report?.header?.league && !match.league?.name ? { ...match, league: report.header.league } : match,
          )}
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
        {!visit && chosen < games.length - 1 && (
          <Stop class={styles.turn} data-side="after" onPress={() => turnTo(chosen + 1)}>
            {t("sadu.matchAfter")}
          </Stop>
        )}
      </div>
      <div class={styles.tabs} role="tablist">
        {tabs.map((name) => (
          <span
            key={name}
            role="tab"
            tabIndex={-1}
            aria-selected={name === tab}
            data-match-tab={name}
            data-stop
            onClick={() => {
              setOpened(undefined);
              setTab(name);
            }}
          >
            {t(TAB_NAMES[name])}
          </span>
        ))}
      </div>
      {opened && (
        <div ref={details} class={styles.page} data-match-details={opened.kind} key={visits.length}>
          {opened.kind === "team" ? (
            <TeamCard
              key={opened.team.id}
              team={opened.team}
              row={table?.find((row) => row.id === opened.team.id)}
              onOpen={openMatch}
              onReady={enterDetails}
            />
          ) : (
            <PlayerCard
              {...opened}
              league={league}
              player={playerOf(report, opened.id)}
              onTeam={(next) => setOpened({ kind: "team", team: next })}
            />
          )}
        </div>
      )}
      {/* Under open details the page stays as it was, scrolled where it was. */}
      <div class={styles.page} data-match-page={tab} hidden={Boolean(opened)}>
        {tab === "summary" && (
          <MatchSummary
            report={report}
            home={home}
            away={away}
            table={table}
            started={live || ended}
            ended={ended}
            onMatch={openMatch}
            onTeam={(entry) => openTeam(refOf(entry))}
            onPlayer={(moment) =>
              open({
                kind: "player",
                id: moment.playerId,
                name: moment.player,
                team: sideRef(moment.teamId === away?.team.id ? "away" : "home"),
              })
            }
          />
        )}
        {tab === "lineup" && (
          <Lineups
            home={lineupOf(report, ids[0])}
            away={lineupOf(report, ids[1])}
            loading={!report}
            onPlayer={(player, which) =>
              open({ kind: "player", id: player.id, name: player.fullName, team: sideRef(which) })
            }
          />
        )}
        {tab === "table" && table && (
          <LeagueTable
            rows={table}
            teamIds={ids}
            round={about?.value?.round ?? []}
            onMatch={openMatch}
            onTeam={(row) => openTeam({ id: row.id, name: row.name })}
          />
        )}
        {tab === "cup" && (
          <CupRounds
            earlier={page < earlier.length ? earlier[page] : undefined}
            road={road}
            teamIds={[String(team.id)]}
            state={(cup?.failed && "failed") || (cup?.value ? "ready" : "loading")}
            page={page}
            pages={pages}
            onPage={setCupPage}
            onMatch={openMatch}
          />
        )}
        {tab === "scorers" && (
          <Scorers
            answer={scorers?.value}
            failed={scorers?.failed}
            teamIds={ids}
            onPlayer={({ id, name, season, team: club, teamId }) =>
              open({ kind: "player", id, name, season, team: club ? { id: teamId, name: club } : undefined })
            }
          />
        )}
      </div>
      <div class={styles.foot}>
        <span>{t("sadu.keysHint")}</span>
        {!visit && <span>{t("sadu.matchOf", { index: chosen + 1, count: games.length })}</span>}
      </div>
    </>
  );
};
