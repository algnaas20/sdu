import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Undo2 } from "lucide-preact";
import type { ComponentChildren, Ref } from "preact";
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "preact/hooks";

import type { SaduTeam } from "../../../../contracts/preferences";
import { useTranslation } from "../../../../shared/i18n/useTranslation";
import { Icon } from "../../../../shared/icons/Icon/Icon";
import type { CardChoice } from "../cardChoices";
import {
  calledOff,
  displayScore,
  formatDate,
  formatShortDate,
  formatTime,
  type Match,
  matchLeague,
  matchState,
  matchTeams,
  type Team,
  timeKnown,
} from "../dashboardData";
import { teamName, venueName } from "../names";
import { saduLanguage } from "../saduLanguage";
import { TeamBadge } from "../TeamBadge";

import { CupRounds } from "./CupRounds";
import { LeagueTable } from "./LeagueTable";
import { Lines } from "./Lines";
import { Lineups } from "./Lineups";
import styles from "./MatchCenter.module.css";
import { ANY_LEAGUE, lineupOf, playerOf, tableFor } from "./matchReport";
import { MatchSummary } from "./MatchSummary";
import type { Opened, TeamRef } from "./opened";
import { PlayerCard } from "./PlayerCard";
import { Scorers } from "./Scorers";
import { Stop } from "./Stop";
import { type Arrow, entryOf, focusStop, nextStop, stopsIn } from "./stops";
import { TeamGames } from "./TeamGames";
import { TieRow } from "./TieRow";
import { type Choices as ChoiceMemory } from "./useChoice";
import { leagueOf, useCup, useLeague, useReport, useResults, useRound, useScorers } from "./useMatchCenter";

const SECTION_NAMES = {
  summary: "sadu.tabSummary",
  lineup: "sadu.tabLineup",
  table: "sadu.tabTable",
  round: "sadu.tabRound",
  cup: "sadu.tabCup",
  scorers: "sadu.tabScorers",
  settings: "common.settings",
} as const;
/** The last two are the teams of the game, with the games of each. */
type Section = "away" | "home" | keyof typeof SECTION_NAMES;

/** A game opened from a list, and where to go back to. */
interface Visit {
  /** The place on the page of what was pressed. */
  readonly at: number;
  readonly match: Match;
  readonly opened?: Opened;
  readonly section: Section;
}

/** Walking down the sections must not load every one of them on the way. */
const SETTLE_MS = 300;

/**
 * The match sheet: the game on top, its sections in a list on the reading side, and one section beside it. Up and down
 * choose a section and show it at once, a step sideways or OK goes into it, Back comes out again step by step.
 */
export const MatchCenter = ({
  team,
  upcoming,
  first,
  keys,
  unknown = false,
  choices: own,
  onChoice,
}: {
  /** The settings of this card, in a section of their own. */
  choices: readonly CardChoice[];
  /** The game the card showed when it was opened. */
  first?: string;
  /** Takes a key of the remote; false when the sheet has nothing left to go back from. */
  keys: Ref<(key: string) => boolean>;
  onChoice(choice: CardChoice): void;
  team: SaduTeam;
  /** The team's games have not come yet: that is not the same as having none. */
  unknown?: boolean;
  upcoming: readonly Match[];
}) => {
  const { t } = useTranslation();
  const [wantedSection, setSection] = useState<Section>("summary");
  const [settled, setSettled] = useState<Section>("summary");
  const [opened, setOpened] = useState<Opened>();
  const [visits, setVisits] = useState<readonly Visit[]>([]);
  /** What the remote stands on: the sections, the choice above a page, or what the page lists. */
  const [zone, setZone] = useState<"choice" | "list" | "menu">("menu");
  const menu = useRef<HTMLDivElement>(null);
  /** What was pressed to open the details: the remote stands on it again when they close. */
  const pressed = useRef<HTMLElement | null>(null);
  /** Details were open until now. */
  const hadDetails = useRef(false);
  const choices = useRef<ChoiceMemory>(new Map());
  /** The place to stand on as soon as the list it is in has come; any key gives it up. */
  const awaited = useRef<number>();
  const results = useResults(upcoming.length ? undefined : team.id)?.value ?? [];
  const visit = visits.length ? visits[visits.length - 1] : undefined;
  const match =
    visit?.match ?? upcoming.find((game) => game.id === first) ?? upcoming[0] ?? results[results.length - 1];
  const report = useReport(match);
  const league = leagueOf(match) === ANY_LEAGUE ? report?.header?.league?.slug : leagueOf(match);
  const about = useLeague(league)?.value;
  const game = report?.header?.competitions?.[0];
  const teams = match ? matchTeams(game?.competitors?.length ? { ...match, competitions: [game] } : match) : [];
  const [home, away] = teams as (Team | undefined)[];
  const table = tableFor(about?.tables ?? [], [home?.team.id, away?.team.id]);
  const sections: Section[] = [
    "summary",
    "lineup",
    ...(table ? (["table"] as const) : []),
    ...(table ? (["round"] as const) : []),
    ...(about?.knockout ? (["cup"] as const) : []),
    // Friendlies have neither a table nor rounds, and no scorers worth a page.
    ...(table || about?.knockout ? (["scorers"] as const) : []),
    ...(home ? (["home"] as const) : []),
    ...(away ? (["away"] as const) : []),
    "settings",
  ];
  const section = sections.includes(wantedSection) ? wantedSection : "summary";
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(section), SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [section]);
  // Both: a game opened from the round starts at its summary, and must not fetch its own round on the way.
  const rests = (name: Section) => settled === name && section === name;
  const round = useRound(league, match, rests("round"));
  const cup = useCup(league, rests("cup"));
  const scorers = useScorers(league, rests("scorers"));

  const menuItem = () => menu.current?.querySelector<HTMLElement>("[aria-selected=true]");
  const page = () => menu.current?.parentElement?.querySelector<HTMLElement>("[data-match-page]:not([hidden])");
  const settle = () => {
    const open = page();
    const stop = awaited.current !== undefined && open ? stopsIn(open)[awaited.current] : undefined;
    // An answer that comes while the sheet fades away must not call the remote back into it.
    if (stop && !stop.closest("[data-closing]")) {
      awaited.current = undefined;
      focusStop(stop);
    }
  };
  // Another game starts at its sections; what waits for its list is stood on after that.
  useLayoutEffect(() => menuItem()?.focus({ preventScroll: true }), [visits.length]);
  useLayoutEffect(settle);

  const open = (next: Opened) => {
    if (!opened) {
      pressed.current = document.activeElement as HTMLElement | null;
    }
    awaited.current = 0;
    setOpened(next);
  };
  const openMatch = (next: Match) => {
    if (next.id !== match?.id) {
      const from = page();
      const at = from ? stopsIn(from).indexOf(document.activeElement as HTMLElement) : -1;
      setVisits([...visits, { match: next, section, opened, at }]);
    }
    awaited.current = undefined;
    setOpened(undefined);
    setSection("summary");
    menuItem()?.focus({ preventScroll: true });
  };
  const choose = (next: Section) => {
    awaited.current = undefined;
    setOpened(undefined);
    setSection(next);
    menu.current?.querySelector<HTMLElement>(`[data-section="${next}"]`)?.focus({ preventScroll: true });
  };
  /** One step back; false when there is none. */
  const back = () => {
    if (opened) {
      awaited.current = undefined;
      setOpened(undefined);
      return true;
    }
    if (zone !== "menu") {
      menuItem()?.focus({ preventScroll: true });
      return true;
    }
    if (visit) {
      setVisits(visits.slice(0, -1));
      setSection(visit.section);
      setOpened(visit.opened);
      awaited.current = visit.at < 0 ? undefined : visit.at;
      return true;
    }
    return false;
  };
  // Details closed: back onto what opened them.
  useLayoutEffect(() => {
    const closed = hadDetails.current && !opened;
    hadDetails.current = Boolean(opened);
    if (closed) {
      const from = pressed.current;
      pressed.current = null;
      if (from?.isConnected && from.offsetParent) {
        focusStop(from);
      } else {
        menuItem()?.focus({ preventScroll: true });
      }
    }
  }, [opened]);

  const refOf = (entry: Team): TeamRef => ({
    id: entry.team.id,
    name: entry.team.displayName,
    logo: entry.team.logo,
  });
  const sideRef = (which: "away" | "home") => {
    const entry = which === "home" ? home : away;
    return entry && refOf(entry);
  };
  const rtl = saduLanguage() === "ar";
  const into: Arrow = rtl ? "ArrowLeft" : "ArrowRight";
  const outOf: Arrow = rtl ? "ArrowRight" : "ArrowLeft";
  useImperativeHandle(keys, () => (key: string) => {
    if (key === "Escape") {
      return back();
    }
    awaited.current = undefined;
    const shown = page();
    const active = document.activeElement as HTMLElement | null;
    const from = active && shown?.contains(active) && active.dataset.stop !== undefined ? active : undefined;
    const arrow = /^Arrow(Up|Down|Left|Right)$/.test(key) ? (key as Arrow) : undefined;
    if (from && shown) {
      if (key === "Enter" && !from.dataset.choice) {
        from.click();
        return true;
      }
      const named =
        section === "lineup" && !opened ? sideRef(from.dataset.choice === "away" ? "away" : "home") : undefined;
      if (key === "Enter" && named) {
        // OK on the name of a team above the pitch: its games.
        open({ kind: "team", team: named });
        return true;
      }
      // OK on any other choice goes into what it shows, as down does.
      const next = arrow ?? (key === "Enter" ? "ArrowDown" : undefined);
      const to = next && nextStop(shown, from, next);
      if (to) {
        focusStop(to);
        if (to.dataset.choice) {
          to.click();
        }
      } else if (next === outOf && !opened) {
        menuItem()?.focus({ preventScroll: true });
      }
      return true;
    }
    if (opened) {
      return true;
    }
    if (arrow === "ArrowUp" || arrow === "ArrowDown") {
      const next = sections[sections.indexOf(section) + (arrow === "ArrowDown" ? 1 : -1)] as Section | undefined;
      choose(next ?? section);
    } else if ((key === "Enter" || arrow === into) && shown) {
      const entry = entryOf(shown);
      if (entry) {
        focusStop(entry);
      }
    }
    return true;
  });

  if (!match) {
    return <p class={styles.note}>{t(unknown ? "sadu.matchesOffline" : "sadu.noFixture")}</p>;
  }
  const status = game?.status ?? matchState(match);
  const off = calledOff(match);
  const live = status?.type?.state === "in" && !off;
  const ended = status?.type?.state === "post" && !off;
  const started = live || ended;
  const venue = venueName(report?.gameInfo?.venue?.fullName ?? match.competitions[0]?.venue?.fullName ?? "");
  const clock =
    status?.type?.name === "STATUS_HALFTIME"
      ? t("sadu.halfTime")
      : t("sadu.matchMinute", { minute: status?.displayClock ?? "" });
  const ids = [home?.team.id, away?.team.id] as const;
  const shootout = home?.shootoutScore !== undefined && away?.shootoutScore !== undefined;
  const rated = started && league ? { id: match.id, league } : undefined;
  const facts = [
    (live && clock) || (off && t(`sadu.${off}`)) || (ended ? t("sadu.elapsed") : ""),
    matchLeague(report?.header?.league && !match.league?.name ? { ...match, league: report.header.league } : match),
    formatDate(match.date),
    venue,
  ].filter(Boolean);
  const badge = (entry: Team | undefined) =>
    entry && (
      <>
        <TeamBadge team={entry} />
        <strong>{teamName(entry.team.displayName, entry.team.id)}</strong>
      </>
    );
  const hint = (icons: ComponentChildren, text: string) => (
    <span>
      <kbd>{icons}</kbd>
      {text}
    </span>
  );
  const upDown = (
    <>
      <Icon icon={ArrowUp} />
      <Icon icon={ArrowDown} />
    </>
  );
  const sideways = (
    <>
      <Icon icon={ArrowLeft} />
      <Icon icon={ArrowRight} />
    </>
  );
  const side = section === "home" || section === "away" ? section : undefined;
  const sideTeam = side && sideRef(side);
  return (
    <>
      <div class={styles.strip} data-live={live ? "true" : undefined}>
        <span data-side="home">{badge(home)}</span>
        <b>
          {started ? (
            <>
              <bdi>{home && displayScore(home)}</bdi>
              {" – "}
              <bdi>{away && displayScore(away)}</bdi>
            </>
          ) : (
            (timeKnown(match) ? formatTime : formatShortDate)(match.date)
          )}
        </b>
        <span data-side="away">{badge(away)}</span>
        <small>
          {shootout && (
            <>
              {t("sadu.shootout")} <bdi>{home.shootoutScore}</bdi>
              {" – "}
              <bdi>{away.shootoutScore}</bdi>
              {" · "}
            </>
          )}
          {facts.join(" · ")}
        </small>
      </div>
      <div class={styles.main} data-focus-ground="drop">
        <i class={styles.drop} data-focus-drop aria-hidden="true" />
        <div ref={menu} class={styles.menu} role="tablist">
          {sections.map((name) => (
            <div
              key={name}
              role="tab"
              tabIndex={-1}
              aria-selected={name === section}
              data-section={name}
              onClick={() => choose(name)}
              onFocus={() => setZone("menu")}
            >
              {name === "home" || name === "away" ? badge(name === "home" ? home : away) : t(SECTION_NAMES[name])}
            </div>
          ))}
        </div>
        <div
          class={styles.side}
          onFocusCapture={(event) => setZone((event.target as HTMLElement).dataset.choice ? "choice" : "list")}
        >
          {opened && (
            <div class={styles.page} data-match-page="opened" data-match-details={opened.kind} key={visits.length}>
              {opened.kind === "team" ? (
                <TeamGames
                  choices={choices.current}
                  key={opened.team.id}
                  team={opened.team}
                  row={table?.find((row) => row.id === opened.team.id)}
                  onOpen={openMatch}
                  onReady={settle}
                />
              ) : (
                <PlayerCard
                  {...opened}
                  league={league}
                  rated={rated}
                  player={playerOf(report, opened.id)}
                  onTeam={(next) => open({ kind: "team", team: next })}
                />
              )}
            </div>
          )}
          {/* Under open details the page stays as it was, scrolled where it was. */}
          <div class={styles.page} data-match-page={section} hidden={Boolean(opened)} key={match.id + section}>
            {section === "summary" && (
              <MatchSummary
                report={report}
                home={home}
                away={away}
                table={table}
                started={started}
                ended={ended}
                onPlayer={(moment) =>
                  open({
                    kind: "player",
                    id: moment.playerId,
                    name: moment.player,
                    // An own goal is filed under the side it counts for, not under the scorer's.
                    team: sideRef((moment.teamId === away?.team.id) !== (moment.kind === "own") ? "away" : "home"),
                  })
                }
              />
            )}
            {section === "lineup" && (
              <Lineups
                choices={choices.current}
                first={away?.team.id === String(team.id) ? "away" : "home"}
                lineups={{ home: lineupOf(report, ids[0]), away: lineupOf(report, ids[1]) }}
                teams={{ home, away }}
                game={settled === "lineup" ? rated : undefined}
                loading={!report}
                started={started}
                onPlayer={(player, which) =>
                  open({ kind: "player", id: player.id, name: player.fullName, team: sideRef(which) })
                }
              />
            )}
            {section === "table" && table && (
              <LeagueTable
                rows={table}
                ownId={String(team.id)}
                teamIds={ids}
                onTeam={(row) => open({ kind: "team", team: { id: row.id, name: row.name } })}
              />
            )}
            {section === "round" && (
              <Lines>
                {round?.value?.map((tie) => (
                  <TieRow key={tie.id} tie={tie} teamIds={ids} onOpen={openMatch} />
                ))}
                {!round?.value?.length && (
                  <p class={styles.note}>
                    {t(
                      (round?.value && "sadu.noGames") ||
                        (round?.failed ? "sadu.matchesOffline" : "sadu.centerLoading"),
                    )}
                  </p>
                )}
              </Lines>
            )}
            {section === "settings" &&
              own.map((choice) => (
                <Stop key={choice.id} class={styles.choiceRow} onPress={() => onChoice(choice)}>
                  <strong>{t(choice.title)}</strong>
                  {choice.value && <b>{"keys" in choice.value ? choice.value.keys.map((key) => t(key)).join(" · ") : <bdi>{choice.value.text}</bdi>}</b>}
                </Stop>
              ))}
            {section === "cup" && (
              <CupRounds
                choices={choices.current}
                rounds={cup?.value ?? []}
                teamIds={[String(team.id)]}
                state={(cup?.failed && "failed") || (cup?.value ? "ready" : "loading")}
                onMatch={openMatch}
              />
            )}
            {section === "scorers" && (
              <Scorers
                choices={choices.current}
                answer={scorers?.value}
                failed={scorers?.failed}
                teamIds={ids}
                onPlayer={({ id, name, season, team: club, teamId }) =>
                  open({ kind: "player", id, name, season, team: club ? { id: teamId, name: club } : undefined })
                }
              />
            )}
            {side && sideTeam && (
              <TeamGames
                choices={choices.current}
                team={sideTeam}
                row={table?.find((row) => row.id === sideTeam.id)}
                wanted={settled === side}
                onOpen={openMatch}
                onReady={settle}
              />
            )}
          </div>
        </div>
      </div>
      <div class={styles.foot}>
        {zone === "choice" && (
          <>
            {hint(sideways, t("sadu.keySwitch"))}
            {hint(<Icon icon={ArrowDown} />, t("sadu.keyDown"))}
            {section === "lineup" && !opened && hint("OK", t("sadu.keyGames"))}
          </>
        )}
        {zone === "list" && (
          <>
            {hint(
              <>
                {upDown}
                {section === "lineup" && !opened && sideways}
              </>,
              t("sadu.keyMove"),
            )}
            {hint("OK", t("sadu.keyOpen"))}
          </>
        )}
        {zone !== "menu" ? (
          hint(<Icon icon={Undo2} />, t(opened ? "sadu.keyReturn" : "sadu.keyMenu"))
        ) : (
          <>
            {hint(upDown, t("sadu.keyPick"))}
            {/* Before kick-off the first section is only read. */}
            {(section !== "summary" || started) &&
              hint(<Icon icon={rtl ? ArrowLeft : ArrowRight} />, t("sadu.keyEnter"))}
            {hint(<Icon icon={Undo2} />, t(visit ? "sadu.keyReturn" : "sadu.keyExit"))}
          </>
        )}
      </div>
    </>
  );
};
