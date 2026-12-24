import { Fragment } from "preact";
import { createPortal, memo } from "preact/compat";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

import { shareSaduIdleChoices } from "../../../platform/tizen/saduIdleChoices";
import {
  configureSaduAppProfiles,
  configureSaduIdle,
  configureSaduWatcherOptions,
  setSaduSleepTimer,
  startSamsungHomeCleanup,
} from "../../../platform/tizen/saduSystem";
import { setNativeScreensaver } from "../../../platform/tizen/setNativeScreensaver";
import { useStore, useStoreSelector } from "../../../shared/hooks/useStore";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { isMediaPlaying } from "../../../shared/mediaPlaying";
import { GlassSurface } from "../../../shared/turaif/GlassSurface/GlassSurface";
import { tvSystem } from "../../../shared/tvSystem";
import type { HomeEnvironment } from "../../types";
import { HomeControl } from "../HomeControl/HomeControl";

import {
  displayScore,
  formatFullDate,
  formatHijri,
  formatTime,
  type Match,
  matchLeague,
  matchState,
  matchTeams,
  mergedMatches,
  saduCityName,
  setClockHours,
  setHijriShift,
  setSaduLanguage,
  upcomingMatches,
  useDashboardData,
} from "./dashboardData";
import { DetailSheet } from "./DetailSheet";
import { MatchCenter } from "./MatchCenter/MatchCenter";
import { MatchKickoff } from "./MatchKickoff";
import { teamName } from "./names";
import { PrayerDetails } from "./PrayerDetails";
import { PrayerSummary } from "./PrayerSummary";
import styles from "./SaduDashboard.module.css";
import { SaduIdleCard } from "./SaduIdle/SaduIdleCard";
import { useSaduIdle } from "./SaduIdle/useSaduIdle";
import { TeamBadge } from "./TeamBadge";
import { TEAM_KEYS, teamSlot } from "./teamKeys";
import { type WeatherAlert, weatherAlert } from "./weatherAlert";
import { WeatherDetails } from "./WeatherDetails";
import { describeWeather, WeatherIcon } from "./WeatherIcon";

const STALE_WEATHER_MS = 90 * 60 * 1000;

const describeAlert = (alert: WeatherAlert, t: ReturnType<typeof useTranslation>["t"]) => {
  if (alert.kind === "dust") {
    return t(alert.heavy ? "sadu.alertDustHeavy" : "sadu.alertDust");
  }
  if (alert.kind === "heat") {
    return t("sadu.alertHeat", { high: alert.high });
  }
  return t(alert.kind === "storm" ? "sadu.alertStorm" : "sadu.alertRain", { time: formatTime(alert.at) });
};

export const dashboardKeys = ["sadu-prayer", "sadu-weather", ...TEAM_KEYS] as const;
type Card = (typeof dashboardKeys)[number];

export const SaduDashboard = memo(
  ({
    env,
    visible,
    card,
    onClose,
  }: {
    env: HomeEnvironment;
    visible: boolean;
    card: Card | undefined;
    onClose(): void;
  }) => {
    const { t, language } = useTranslation();
    // Set before any card renders: dates, prayer, team and weather words follow the launcher language.
    setSaduLanguage(language === "ar" ? "ar" : "en");
    const hijriShift = useStoreSelector(env.settings, (settings) => settings.saduHijriShift);
    setHijriShift(hijriShift);
    const now = useStore(env.status.time);
    const preferences = useStore(env.settings);
    const inputPlayback = useStoreSelector(env.runtime.inputs, (snapshot) => snapshot.playback);
    const {
      idle,
      wake,
      end: endIdle,
    } = useSaduIdle({
      enabled: preferences.saduIdleEnabled,
      minutes: preferences.saduIdleMinutes,
      mediaPlaying: () => isMediaPlaying(inputPlayback),
    });
    const matchKeys = useRef<(key: string) => boolean>(null);
    // The card whose details are on screen; it outlives `card` while the sheet shrinks back.
    const [shown, setShown] = useState<Card>();
    const [pageVisible, setPageVisible] = useState(!document.hidden);
    // Scrolling to the library does not leave Home: retain its data refresh lifecycle.
    const data = useDashboardData(pageVisible, preferences.showWeather, {
      teams: preferences.saduTeams,
      city: preferences.saduCity,
      matchesEnabled: preferences.saduShowMatches,
    });
    const teamTitle = (slot: number) => {
      const team = preferences.saduTeams[slot];
      return (language === "ar" ? team?.ar : team?.en) ?? "";
    };
    const titleOf = (key: Card) => {
      if (key === "sadu-prayer") {
        return t("sadu.prayerTimes");
      }
      return key === "sadu-weather" ? t("sadu.weatherOf", { city: saduCityName() }) : teamTitle(teamSlot(key));
    };
    useEffect(() => {
      const update = () => setPageVisible(!document.hidden);
      document.addEventListener("visibilitychange", update);
      return () => document.removeEventListener("visibilitychange", update);
    }, []);
    const close = useRef<HTMLButtonElement>(null);
    const fixtures = preferences.saduTeams.map((_, slot) => upcomingMatches(data.fixtures?.[slot], now));
    // When two of the teams meet, the second one's row shows its following game instead of a copy.
    const rows = fixtures.reduce<(Match | undefined)[]>(
      (taken, games) => [...taken, games.find((game) => !taken.some((other) => other?.id === game.id))],
      [],
    );
    const idleMatches = mergedMatches(fixtures);
    if (card && card !== shown) {
      setShown(card);
    }
    const currentWeather = data.weather?.current;
    const weatherCode = currentWeather?.weather_code;
    const weatherState = describeWeather(weatherCode);
    const matchesNote = () => {
      if (data.fixtures) {
        return t("sadu.noFixture");
      }
      return t(data.matchesFailed ? "sadu.matchesOffline" : "sadu.matchesLoading");
    };
    const alert = weatherAlert(data.weather, data.dust, now);
    const alertText = alert && describeAlert(alert, t);
    const weatherStale = Boolean(data.weatherAt && now - data.weatherAt > STALE_WEATHER_MS);

    useEffect(() => startSamsungHomeCleanup(), []);
    useEffect(() => {
      void configureSaduAppProfiles(preferences.saduAppProfilesEnabled).catch((error: unknown) =>
        console.warn("App profiles unavailable", error),
      );
    }, [preferences.saduAppProfilesEnabled]);
    useEffect(() => {
      void configureSaduWatcherOptions(
        preferences.saduBackgroundCloseHours,
        preferences.saduIdleOverHdmi,
        preferences.saduRemoteRemap,
      ).catch((error: unknown) => console.warn("Watcher options unavailable", error));
    }, [preferences.saduBackgroundCloseHours, preferences.saduIdleOverHdmi, preferences.saduRemoteRemap]);
    const sleepAt = preferences.saduSleep?.at ?? null;
    const sleepSent = useRef(sleepAt);
    useEffect(() => {
      // Only a choice made now is sent: a Home that starts again (after the TV was turned off) must not arm a
      // timer the watcher already dropped.
      if (sleepSent.current === sleepAt) {
        return;
      }
      sleepSent.current = sleepAt;
      void setSaduSleepTimer(sleepAt).catch((error: unknown) => console.warn("Sleep timer unavailable", error));
    }, [sleepAt]);
    setClockHours(preferences.timeFormat);
    useEffect(() => {
      (tvSystem().configureIdle ?? configureSaduIdle)(preferences.saduIdleEnabled, preferences.saduIdleMinutes);
    }, [preferences.saduIdleEnabled, preferences.saduIdleMinutes]);
    useEffect(() => {
      shareSaduIdleChoices({
        city: preferences.saduCity,
        language: language === "ar" ? "ar" : "en",
        teams: preferences.saduTeams,
        timeFormat: preferences.timeFormat,
      });
    }, [language, preferences.saduCity, preferences.saduTeams, preferences.timeFormat]);

    useLayoutEffect(() => {
      if (card) {
        close.current?.focus();
      }
    }, [card]);

    useEffect(() => {
      let previousPlayback = env.runtime.inputs.getSnapshot().playback;
      const update = () =>
        setNativeScreensaver(document.hidden || env.runtime.inputs.getSnapshot().playback !== "idle");
      const restore = () => setNativeScreensaver(true);
      update();
      const unsubscribeInputs = env.runtime.inputs.subscribe(() => {
        const playback = env.runtime.inputs.getSnapshot().playback;
        if (playback !== previousPlayback) {
          previousPlayback = playback;
          update();
        }
      });
      document.addEventListener("visibilitychange", update);
      window.addEventListener("pagehide", restore);
      return () => {
        document.removeEventListener("visibilitychange", update);
        window.removeEventListener("pagehide", restore);
        unsubscribeInputs();
        restore();
      };
    }, [env.runtime.inputs]);

    useLayoutEffect(() => {
      if (!card && !idle) {
        return;
      }
      const handle = (event: KeyboardEvent) => {
        if (event.key === "Home") {
          endIdle();
          if (card) {
            onClose();
          }
          return;
        }
        event.stopImmediatePropagation();
        event.preventDefault();
        if (idle) {
          wake();
        } else if (event.key === "Escape" || event.keyCode === 10009) {
          // Inside the match sheet Back first returns one step (a player, a team, another game).
          if (teamSlot(card) < 0 || !matchKeys.current?.("Escape")) {
            onClose();
          }
        } else if (teamSlot(card) >= 0) {
          matchKeys.current?.(event.key);
        } else if (event.key === "Enter") {
          onClose();
        }
      };
      window.addEventListener("keydown", handle, true);
      return () => window.removeEventListener("keydown", handle, true);
    }, [card, idle, onClose, wake, endIdle]);

    return (
      <>
        <section class={styles.dashboard} aria-label={t("sadu.dashboard")} aria-hidden={!visible}>
          <div class={styles.left}>
            {preferences.saduShowPrayer && (
              <HomeControl
                env={env}
                registered={visible}
                controlKey="sadu-prayer"
                className={styles.card + " " + styles.prayer}
                title={titleOf("sadu-prayer")}
              >
                <PrayerSummary active={visible && pageVisible && !idle && !card} />
              </HomeControl>
            )}
          </div>
          <div class={styles.right}>
            {preferences.showWeather && (
              <HomeControl
                env={env}
                registered={visible}
                controlKey="sadu-weather"
                className={styles.card + " " + styles.weather}
                title={titleOf("sadu-weather")}
              >
                <GlassSurface />
                <div>
                  <span class={styles.label}>{saduCityName()}</span>
                  <span class={styles.summary}>{weatherState}</span>
                  {weatherStale && data.weatherAt && (
                    <small class={styles.weatherRange}>
                      {t("sadu.lastUpdate", { time: formatTime(data.weatherAt) })}
                    </small>
                  )}
                  {!weatherStale && alertText && (
                    <small class={styles.weatherAlert} data-weather-alert={alert?.kind}>
                      {alertText}
                    </small>
                  )}
                  {!weatherStale && !alertText && data.weather?.daily && (
                    <small class={styles.weatherRange} dir={language === "ar" ? "rtl" : "ltr"}>
                      {t("sadu.highs")} <bdi>{Math.round(data.weather.daily.temperature_2m_max[0])}°</bdi> ·{" "}
                      {t("sadu.lows")} <bdi>{Math.round(data.weather.daily.temperature_2m_min[0])}°</bdi>
                    </small>
                  )}
                </div>
                <div class={styles.weatherNow}>
                  <WeatherIcon code={weatherCode} day={currentWeather?.is_day !== 0} />
                  <strong dir="ltr">{currentWeather ? Math.round(currentWeather.temperature_2m) + "°" : "—"}</strong>
                </div>
              </HomeControl>
            )}
            <div
              class={styles.scoreboard}
              data-tight={rows.length > 2 ? "true" : undefined}
              hidden={!preferences.saduShowMatches}
            >
              <GlassSurface />
              {rows.map((match, row) => {
                const key = TEAM_KEYS[row];
                const teams = match ? matchTeams(match) : [];
                const status = match ? matchState(match) : undefined;
                const live = status?.type?.state === "in";
                const ended = status?.type?.state === "post";
                const league = match ? matchLeague(match) : "";
                return (
                  <Fragment key={key}>
                    {row > 0 && <i class={styles.cutBand} aria-hidden="true" />}
                    <HomeControl
                      env={env}
                      registered={preferences.saduShowMatches}
                      controlKey={key}
                      className={styles.match}
                      title={teamTitle(row)}
                    >
                      <span class={styles.teamStrip}>
                        {teams.map((team, index) => (
                          <>
                            {index === 1 && (
                              <b class={styles.matchScore} data-match-live-score={live ? "" : undefined}>
                                {live || ended ? (
                                  <>
                                    <bdi>{displayScore(teams[0])}</bdi>
                                    {" – "}
                                    <bdi>{displayScore(teams[1])}</bdi>
                                  </>
                                ) : (
                                  <span class={styles.versus}>{t("sadu.versus")}</span>
                                )}
                              </b>
                            )}
                            <span class={styles.teamSummary} key={team.team.displayName} data-match-team>
                              <TeamBadge team={team} />
                              <strong>{teamName(team.team.displayName, team.team.id)}</strong>
                            </span>
                          </>
                        ))}
                        {!teams.length && <span class={styles.matchesNote}>{matchesNote()}</span>}
                      </span>
                      <span class={styles.kickoff}>
                        <span class={styles.matchLeague} data-match-league>
                          {league || teamTitle(row)}
                        </span>
                        {ended && <span>{t("sadu.elapsed")}</span>}
                        {match && !live && !ended && (
                          <MatchKickoff date={match.date} now={now} active={visible && pageVisible && !idle && !card} />
                        )}
                        {live && (
                          <b class={styles.matchTimer} data-match-clock>
                            <span class={styles.liveDot} data-live-indicator aria-hidden="true" />
                            {status?.displayClock && status.type?.name !== "STATUS_HALFTIME"
                              ? t("sadu.matchMinute", { minute: status.displayClock })
                              : t(status?.type?.name === "STATUS_HALFTIME" ? "sadu.halfTime" : "sadu.live")}
                          </b>
                        )}
                      </span>
                    </HomeControl>
                  </Fragment>
                );
              })}
            </div>
          </div>
        </section>
        <DetailSheet
          open={Boolean(card)}
          kind={shown}
          origin={shown ? env.nodes.get(shown) : undefined}
          label={shown ? titleOf(shown) : ""}
          onClosed={() => setShown(undefined)}
        >
          {shown && teamSlot(shown) < 0 && (
            <div class={styles.heading}>
              <div>
                <h2>{titleOf(shown)}</h2>
                <span class={styles.subtitle}>
                  {shown === "sadu-prayer" ? saduCityName() + " · " + formatHijri(now) : formatFullDate(now)}
                </span>
              </div>
              <button ref={close} class={styles.back} onClick={onClose}>
                {t("sadu.back")}
              </button>
            </div>
          )}
          {shown && teamSlot(shown) < 0 && <i class={styles.cutBand} aria-hidden="true" />}
          {shown === "sadu-prayer" && <PrayerDetails now={now} active={Boolean(card) && pageVisible} />}
          {shown === "sadu-weather" &&
            (data.weather ? <WeatherDetails weather={data.weather} now={now} /> : <p>{t("sadu.weatherPending")}</p>)}
          {teamSlot(shown) >= 0 && (
            <MatchCenter
              // Another team is another sheet: its own game, its own tab.
              key={shown}
              keys={matchKeys}
              team={preferences.saduTeams[teamSlot(shown)]}
              upcoming={fixtures[teamSlot(shown)] ?? []}
              first={rows[teamSlot(shown)]?.id}
              onClose={onClose}
            />
          )}
        </DetailSheet>
        {idle &&
          createPortal(
            <SaduIdleCard
              now={now}
              showTime={preferences.showTime}
              showDate={preferences.showDate}
              weather={preferences.showWeather ? currentWeather : undefined}
              matches={preferences.saduShowMatches ? idleMatches : undefined}
              onWake={wake}
            />,
            document.body,
          )}
      </>
    );
  },
);
