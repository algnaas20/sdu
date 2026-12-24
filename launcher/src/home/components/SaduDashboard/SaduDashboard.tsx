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
import type { HomeEnvironment } from "../../types";
import { HomeControl } from "../HomeControl/HomeControl";

import {
  displayScore,
  formatFullDate,
  formatHijri,
  formatTime,
  matchLeague,
  matchState,
  matchTeams,
  saduCityName,
  setClockHours,
  setSaduLanguage,
  upcomingMatches,
  useDashboardData,
} from "./dashboardData";
import { DetailSheet } from "./DetailSheet";
import { MatchDetails } from "./MatchDetails";
import { MatchKickoff } from "./MatchKickoff";
import { teamName } from "./names";
import { PrayerDetails } from "./PrayerDetails";
import { PrayerSummary } from "./PrayerSummary";
import styles from "./SaduDashboard.module.css";
import { SaduIdleCard } from "./SaduIdleCard";
import { TeamBadge } from "./TeamBadge";
import { WeatherDetails } from "./WeatherDetails";
import { describeWeather, WeatherIcon } from "./WeatherIcon";

const MINUTE_MS = 60 * 1000;
const STALE_WEATHER_MS = 90 * MINUTE_MS;

export const dashboardKeys = ["sadu-prayer", "sadu-weather", "sadu-hilal", "sadu-nassr"] as const;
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
    const now = useStore(env.status.time);
    const preferences = useStore(env.settings);
    const inputPlayback = useStoreSelector(env.runtime.inputs, (snapshot) => snapshot.playback);
    const [idle, setIdle] = useState(false);
    const [matchIndex, setMatchIndex] = useState(0);
    // The card whose details are on screen; it outlives `card` while the sheet shrinks back.
    const [shown, setShown] = useState<Card>();
    const [pageVisible, setPageVisible] = useState(!document.hidden);
    // Scrolling to the library does not leave Home: retain its data refresh lifecycle.
    const data = useDashboardData(pageVisible, preferences.showWeather || idle, {
      teams: preferences.saduTeams,
      city: preferences.saduCity,
      matchesEnabled: preferences.saduShowMatches || idle,
    });
    // Internal keys stay "sadu-hilal" / "sadu-nassr"; they are the owner's two team slots.
    const title: Record<Card, string> = {
      "sadu-prayer": t("sadu.prayerTimes"),
      "sadu-weather": t("sadu.weatherOf", { city: saduCityName() }),
      "sadu-hilal": language === "ar" ? preferences.saduTeams[0].ar : preferences.saduTeams[0].en,
      "sadu-nassr": language === "ar" ? preferences.saduTeams[1].ar : preferences.saduTeams[1].en,
    };
    useEffect(() => {
      const update = () => setPageVisible(!document.hidden);
      document.addEventListener("visibilitychange", update);
      return () => document.removeEventListener("visibilitychange", update);
    }, []);
    const close = useRef<HTMLButtonElement>(null);
    const hilal = upcomingMatches(data.hilal, now);
    const nassr = upcomingMatches(data.nassr, now);
    // When the two teams play each other, the second row shows its team's following game instead of a copy.
    const secondRow = Math.max(
      0,
      nassr.findIndex((match) => match.id !== hilal[0]?.id),
    );
    if (card && card !== shown) {
      setShown(card);
      setMatchIndex(card === "sadu-nassr" ? secondRow : 0);
    }
    const rows = { "sadu-hilal": hilal[0], "sadu-nassr": nassr[secondRow] };
    const currentWeather = data.weather?.current;
    const weatherCode = currentWeather?.weather_code;
    const weatherState = describeWeather(weatherCode);
    const matches = (card ?? shown) === "sadu-hilal" ? hilal : nassr;

    const subtitle: Record<Card, string> = {
      "sadu-prayer": saduCityName() + " · " + formatHijri(now),
      "sadu-weather": formatFullDate(now),
      "sadu-hilal": t("sadu.matchesOf", { team: title["sadu-hilal"] }),
      "sadu-nassr": t("sadu.matchesOf", { team: title["sadu-nassr"] }),
    };
    const matchesNote = () => {
      if (data.hilal) {
        return t("sadu.noFixture");
      }
      return t(data.matchesFailed ? "sadu.matchesOffline" : "sadu.matchesLoading");
    };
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
      configureSaduIdle(preferences.saduIdleEnabled, preferences.saduIdleMinutes);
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
      if (!preferences.saduIdleEnabled) {
        setIdle(false);
        return;
      }
      setIdle(false);
      let timer = 0;
      const mediaPlaying = () => isMediaPlaying(inputPlayback);
      const reset = () => {
        window.clearTimeout(timer);
        if (document.hidden || mediaPlaying()) {
          setIdle(false);
          return;
        }
        timer = window.setTimeout(() => {
          if (mediaPlaying()) {
            reset();
          } else {
            setIdle(true);
          }
        }, preferences.saduIdleMinutes * MINUTE_MS);
      };
      reset();
      window.addEventListener("keydown", reset, true);
      window.addEventListener("pointerdown", reset, true);
      document.addEventListener("visibilitychange", reset);
      document.addEventListener("play", reset, true);
      document.addEventListener("pause", reset, true);
      document.addEventListener("ended", reset, true);
      const unsubscribeFireplace = window.Fireplace?.subscribe?.(reset);
      return () => {
        window.clearTimeout(timer);
        window.removeEventListener("keydown", reset, true);
        window.removeEventListener("pointerdown", reset, true);
        document.removeEventListener("visibilitychange", reset);
        document.removeEventListener("play", reset, true);
        document.removeEventListener("pause", reset, true);
        document.removeEventListener("ended", reset, true);
        unsubscribeFireplace?.();
      };
    }, [preferences.saduIdleEnabled, preferences.saduIdleMinutes, inputPlayback]);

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
          setIdle(false);
          if (card) {
            onClose();
          }
          return;
        }
        event.stopImmediatePropagation();
        event.preventDefault();
        if (idle) {
          setIdle(false);
        } else if (event.key === "Escape" || event.keyCode === 10009 || event.key === "Enter") {
          onClose();
        } else if (card === "sadu-hilal" || card === "sadu-nassr") {
          if (event.key === "ArrowDown" || event.key === "ArrowLeft") {
            setMatchIndex((index) => Math.min(index + 1, Math.max(0, matches.length - 1)));
          }
          if (event.key === "ArrowUp" || event.key === "ArrowRight") {
            setMatchIndex((index) => Math.max(0, index - 1));
          }
        }
      };
      window.addEventListener("keydown", handle, true);
      return () => window.removeEventListener("keydown", handle, true);
    }, [card, idle, matches.length, onClose]);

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
                title={title["sadu-prayer"]}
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
                title={title["sadu-weather"]}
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
                  {!weatherStale && data.weather?.daily && (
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
            <div class={styles.scoreboard} hidden={!preferences.saduShowMatches}>
              <GlassSurface />
              {(["sadu-hilal", "sadu-nassr"] as const).map((key, row) => {
                const match = rows[key];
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
                      title={title[key]}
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
                          {league || title[key]}
                        </span>
                        {ended && <span>{t("sadu.elapsed")}</span>}
                        {match && !live && !ended && (
                          <MatchKickoff date={match.date} now={now} active={visible && pageVisible && !idle && !card} />
                        )}
                        {live && (
                          <b class={styles.matchTimer} data-match-clock>
                            <span
                              class={styles.liveDot}
                              data-live-indicator
                              data-pulse={visible && pageVisible && !idle && !card ? "true" : undefined}
                              aria-hidden="true"
                            />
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
          label={shown ? title[shown] : ""}
          onClosed={() => setShown(undefined)}
        >
          {shown && (
            <div class={styles.heading}>
              <div>
                <h2>{title[shown]}</h2>
                <span class={styles.subtitle}>{subtitle[shown]}</span>
              </div>
              <button ref={close} class={styles.back} onClick={onClose}>
                {t("sadu.back")}
              </button>
            </div>
          )}
          {shown && <i class={styles.cutBand} aria-hidden="true" />}
          {shown === "sadu-prayer" && <PrayerDetails now={now} active={Boolean(card) && pageVisible} />}
          {shown === "sadu-weather" &&
            (data.weather ? <WeatherDetails weather={data.weather} now={now} /> : <p>{t("sadu.weatherPending")}</p>)}
          {(shown === "sadu-hilal" || shown === "sadu-nassr") && (
            <MatchDetails
              fixtures={matches}
              chosen={Math.min(matchIndex, Math.max(0, matches.length - 1))}
              onChoose={setMatchIndex}
            />
          )}
        </DetailSheet>
        {idle &&
          createPortal(
            <SaduIdleCard
              now={now}
              showTime={preferences.showTime}
              showDate={preferences.showDate}
              weather={currentWeather}
              hilal={data.hilal}
              teamLabel={language === "ar" ? preferences.saduTeams[0].ar : preferences.saduTeams[0].en}
              onWake={() => setIdle(false)}
            />,
            document.body,
          )}
      </>
    );
  },
);
