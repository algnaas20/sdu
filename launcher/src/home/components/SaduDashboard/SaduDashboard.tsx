import { Fragment } from "preact";
import { createPortal, memo } from "preact/compat";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

import { shareSaduIdleChoices } from "../../../platform/tizen/saduIdleChoices";
import {
  configureSaduAppProfiles,
  configureSaduIdle,
  configureSaduWatcherOptions,
  setSaduSleepTimer,
  startSamsungHomeCleanup,
  untilTaken,
} from "../../../platform/tizen/saduSystem";
import { setNativeScreensaver } from "../../../platform/tizen/setNativeScreensaver";
import { shownCameras } from "../../../shared/cameras/cameras";
import { useCameras } from "../../../shared/cameras/useCameras";
import { type CardLeave, inCardSettings } from "../../../shared/cardSettings";
import { useSoon } from "../../../shared/hooks/useSoon";
import { useStore, useStoreSelector } from "../../../shared/hooks/useStore";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { isMediaPlaying } from "../../../shared/mediaPlaying";
import { openCard } from "../../../shared/settingsAt";
import { GlassSurface } from "../../../shared/turaif/GlassSurface/GlassSurface";
import { warmGlass } from "../../../shared/turaif/turaifPainter";
import { tvSystem } from "../../../shared/tvSystem";
import type { HomeEnvironment } from "../../types";
import { CAMERA_SETUP_KEY, cameraOfKey } from "../CamerasCard/cameraKeys";
import { CamerasCard } from "../CamerasCard/CamerasCard";
import { CamerasPage } from "../CamerasPage/CamerasPage";
import { HomeControl } from "../HomeControl/HomeControl";
import { PrayerCall } from "../PrayerCall/PrayerCall";
import { usePrayerPlan } from "../PrayerCall/usePrayerPlan";

import { CardSettings } from "./CardSettings";
import { CardSettingsPlace } from "./CardSettingsPlace";
import {
  calledOff,
  displayScore,
  formatFullDate,
  formatHijri,
  formatTime,
  type Match,
  matchLeague,
  matchState,
  matchTeams,
  mergedMatches,
  penaltiesOf,
  saduCityName,
  setClockHours,
  setHijriShift,
  setSaduLanguage,
  timeKnown,
  upcomingMatches,
  useDashboardData,
  useSaudiHijri,
} from "./dashboardData";
import { DetailSheet } from "./DetailSheet";
import { MatchCenter } from "./MatchCenter/MatchCenter";
import { MatchKickoff } from "./MatchKickoff";
import { teamName } from "./names";
import { PrayerDetails } from "./PrayerDetails";
import { PrayerSummary } from "./PrayerSummary";
import styles from "./SaduDashboard.module.css";
import { idleFeed } from "./SaduIdle/idleFeed";
import { SaduIdleCard } from "./SaduIdle/SaduIdleCard";
import { useSaduIdle } from "./SaduIdle/useSaduIdle";
import { stepCard } from "./stepCard";
import { TeamBadge } from "./TeamBadge";
import { TEAM_KEYS, teamSlot } from "./teamKeys";
import { useGoalPlan } from "./useGoalPlan";
import { type WeatherAlert, weatherAlert } from "./weatherAlert";
import { WeatherDetails } from "./WeatherDetails";
import { describeWeather, WeatherIcon } from "./WeatherIcon";

const STALE_WEATHER_MS = 90 * 60 * 1000;
/** The card has grown to its place by then. */
const SETTINGS_SOON_MS = 700;
/** A card with its settings beside it (SaduDashboard.module.css). */
const BESIDE_GLASS = { height: 1000, radius: 44, width: 1480 };
/** Long enough for one look at the services, short enough not to go on behind the app the idle screen left. */
const ASKED_MS = 45 * 1000;

const describeAlert = (alert: WeatherAlert, t: ReturnType<typeof useTranslation>["t"]) => {
  if (alert.kind === "dust") {
    return t(alert.heavy ? "sadu.alertDustHeavy" : "sadu.alertDust");
  }
  if (alert.kind === "heat") {
    return t("sadu.alertHeat", { high: alert.high });
  }
  return t(alert.kind === "storm" ? "sadu.alertStorm" : "sadu.alertRain", { time: formatTime(alert.at) });
};

export const dashboardKeys = ["sadu-prayer", "sadu-weather", CAMERA_SETUP_KEY, ...TEAM_KEYS] as const;
type Card = (typeof dashboardKeys)[number];
/** The cards whose settings open beside what they show. */
const BESIDE = { "sadu-prayer": "prayer", "sadu-weather": "weather" } as const;
const besideOf = (card: Card | undefined) =>
  card === "sadu-prayer" || card === "sadu-weather" ? BESIDE[card] : undefined;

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
    // The camera that fills the screen.
    const [camera, setCamera] = useState<number>();
    // A prayer is being called on the page.
    const [calling, setCalling] = useState(false);
    const inputPlayback = useStoreSelector(env.runtime.inputs, (snapshot) => snapshot.playback);
    const recorder = useCameras();
    // Refused or locked: nothing is asked of the recorder until he links it again, and the settings say why.
    const barred = recorder.status === "refused" || recorder.status === "locked";
    const cameras =
      preferences.saduCameras && !barred
        ? shownCameras(recorder.cameras, preferences.saduCameraHidden, preferences.saduCameraOrder)
        : [];
    const {
      idle,
      wake,
      end: endIdle,
    } = useSaduIdle({
      enabled: preferences.saduIdleEnabled,
      minutes: preferences.saduIdleMinutes,
      busy: (camera !== undefined && cameras.length > 0) || calling,
      mediaPlaying: () => isMediaPlaying(inputPlayback),
    });
    const plan = usePrayerPlan(preferences, now);
    // What may lie over the cameras of Home: the menu of an app, and the first question of all.
    const covered =
      useStoreSelector(env.state, (state) => state.menu !== null) ||
      preferences.saduSound === null ||
      (calling && tvSystem().cameras?.outside);
    // Turned on, and nothing to be seen yet: the card says what is missing and leads there.
    const unlinked = preferences.saduCameras && tvSystem().cameras !== undefined && !cameras.length;
    // Unlinked or hidden from inside it: the large camera is closed, or it would fill the screen by itself once there is one
    // again. Who did that in its settings goes on in them, on the card that is left.
    const anyCamera = cameras.length > 0;
    const hadCamera = useRef(false);
    const setting = useRef(false);
    useEffect(() => {
      if (hadCamera.current && !anyCamera) {
        setCamera(undefined);
        if (setting.current) {
          openCard(CAMERA_SETUP_KEY);
        }
      }
      hadCamera.current = anyCamera;
    }, [anyCamera]);
    const matchKeys = useRef<(key: string) => boolean>(null);
    // The card whose details are on screen; it outlives `card` while the sheet shrinks back.
    const [shown, setShown] = useState<Card>();
    const [pageVisible, setPageVisible] = useState(!document.hidden);
    useSaudiHijri(pageVisible);
    // Scrolling to the library does not leave Home: retain its data refresh lifecycle.
    const [asked, setAsked] = useState(false);
    useEffect(() => {
      if (!tvSystem().showIdle) {
        return;
      }
      let timer = 0;
      const ask = () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => setAsked(false), ASKED_MS);
        setAsked(true);
      };
      window.addEventListener("sdu-idle-feed", ask);
      return () => {
        window.clearTimeout(timer);
        window.removeEventListener("sdu-idle-feed", ask);
      };
    }, []);
    const data = useDashboardData(pageVisible || asked, preferences.showWeather, {
      behindIdle: asked,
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
      if (key === CAMERA_SETUP_KEY) {
        return t("cameras.title");
      }
      return key === "sadu-weather" ? t("sadu.weatherOf", { city: saduCityName() }) : teamTitle(teamSlot(key));
    };
    useEffect(() => {
      const press = (event: Event) => {
        setCamera((shownNow) => cameraOfKey((event as CustomEvent<string>).detail) ?? shownNow);
      };
      // A notice over an app was answered, now or while the page was still starting.
      const notice = () => {
        const wanted = tvSystem().cameras?.wanted?.();
        if (wanted) {
          setCamera(wanted);
        }
      };
      notice();
      window.addEventListener("sadu-card", press);
      window.addEventListener("sdu-camera-open", notice);
      return () => {
        window.removeEventListener("sadu-card", press);
        window.removeEventListener("sdu-camera-open", notice);
      };
    }, []);
    // As high as the weather and the games beside it, where nothing stands under it and there are games enough.
    const tall =
      preferences.showWeather &&
      preferences.saduShowMatches &&
      preferences.saduTeams.length > 1 &&
      (!cameras.length || preferences.saduCameraPlace === "sky");
    const roomy = cameras.length > 0 && preferences.saduCameraPlace === "sky";
    useLayoutEffect(() => {
      // The clock and the gear stand in line with the cards below them.
      const root = document.documentElement;
      if (roomy) {
        // toggleAttribute() is newer than the oldest TV browser SDU runs on.
        root.setAttribute("data-home-roomy", "");
      }
      return () => root.removeAttribute("data-home-roomy");
    }, [roomy]);
    const closeCamera = useCallback(() => {
      setting.current = false;
      setCamera(undefined);
      tvSystem().cameras?.back?.();
      window.requestAnimationFrame(() => env.bridge.focus());
    }, [env]);
    useEffect(() => {
      if (camera === undefined) {
        return;
      }
      window.addEventListener("sdu-home", closeCamera);
      return () => window.removeEventListener("sdu-home", closeCamera);
    }, [camera, closeCamera]);
    useEffect(() => {
      tvSystem().cameras?.configure({
        on: preferences.saduCameras,
        alerts: preferences.saduCameraAlerts,
        cares: preferences.saduCameraCares,
        except: Object.keys(preferences.saduCameraExcept).filter((app) => preferences.saduCameraExcept[app]),
        hidden: preferences.saduCameraHidden,
        names: preferences.saduCameraNames,
      });
    }, [
      preferences.saduCameraAlerts,
      preferences.saduCameraCares,
      preferences.saduCameraExcept,
      preferences.saduCameraHidden,
      preferences.saduCameraNames,
      preferences.saduCameras,
    ]);
    useEffect(() => {
      const update = () => setPageVisible(!document.hidden);
      document.addEventListener("visibilitychange", update);
      return () => document.removeEventListener("visibilitychange", update);
    }, []);
    const close = useRef<HTMLButtonElement>(null);
    const way = useRef<HTMLButtonElement>(null);
    // The settings of the open card, inside it: not there, seen, or with the remote in them.
    const [settings, setSettings] = useState<"entered" | "seen">();
    const settingsSoon = useSoon(Boolean(card) && besideOf(card) !== undefined, SETTINGS_SOON_MS);
    useEffect(() => {
      if (settingsSoon) {
        warmGlass(BESIDE_GLASS);
      }
    }, [settingsSoon]);
    const leaveSettings = (by: CardLeave) => {
      if (by === "side") {
        return;
      }
      if (shown === CAMERA_SETUP_KEY) {
        if (by === "back") {
          onClose();
        } else {
          setSettings("seen");
          close.current?.focus();
        }
        return;
      }
      // Up from the first row leads to the buttons of the card and leaves them open; Back puts them away.
      setSettings(by === "back" ? undefined : "seen");
      way.current?.focus();
    };
    const fixtures = preferences.saduTeams.map((_, slot) => upcomingMatches(data.fixtures?.[slot], now));
    // When two of the teams meet, the second one's row shows its following game instead of a copy.
    const rows = fixtures.reduce<(Match | undefined)[]>(
      (taken, games) => [...taken, games.find((game) => !taken.some((other) => other?.id === game.id))],
      [],
    );
    const idleMatches = mergedMatches(fixtures);
    useGoalPlan(preferences, idleMatches, data.fixtures !== undefined);
    // A TV that draws the idle card itself is told what it says whenever that changes.
    const told = useRef("");
    useEffect(() => {
      const show = tvSystem().showIdle;
      if (!show || !(pageVisible || asked)) {
        return;
      }
      try {
        const feed = JSON.stringify(
          idleFeed(asked ? Date.now() : now, {
            calm: preferences.saduNightCalm,
            fixtures: preferences.saduShowMatches ? idleMatches : undefined,
            showDate: preferences.showDate,
            showTime: preferences.showTime,
            timeFormat: preferences.timeFormat,
            weather: preferences.showWeather ? data.weather : undefined,
            weatherAt: data.weatherAt,
          }),
        );
        if (feed !== told.current) {
          told.current = feed;
          show(feed);
        }
      } catch (error) {
        // The idle card keeps its last words; a mistake in them must not take the cards of Home down.
        console.error("Idle card", error);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps -- the matches are made anew from data with every minute
    }, [asked, data, language, now, pageVisible, preferences]);
    if (card && card !== shown) {
      setShown(card);
      // Without a recorder there is nothing else on this one: he stands in them at once.
      setSettings(card === CAMERA_SETUP_KEY ? "entered" : undefined);
    }
    const currentWeather = data.weather?.current;
    const weatherCode = currentWeather?.weather_code;
    const weatherState = describeWeather(weatherCode);
    const matchesNote = (row: number) => {
      if (data.fixtures) {
        return t(data.unknown?.[row] ? "sadu.matchesOffline" : "sadu.noFixture");
      }
      return t(data.matchesFailed ? "sadu.matchesOffline" : "sadu.matchesLoading");
    };
    const alert = weatherAlert(data.weather, data.dust, now);
    const alertText = alert && describeAlert(alert, t);
    const weatherStale = Boolean(data.weatherAt && now - data.weatherAt > STALE_WEATHER_MS);

    useEffect(() => startSamsungHomeCleanup(), []);
    useEffect(() => {
      // Only the Samsung watcher keeps a picture for each app.
      if (tvSystem().samsungFeatures) {
        return untilTaken("App profiles", () => configureSaduAppProfiles(preferences.saduAppProfilesEnabled));
      }
    }, [preferences.saduAppProfilesEnabled]);
    useEffect(() => {
      const remote = {
        awayHours: preferences.saduAwayHours,
        glassClarity: preferences.saduGlassClarity,
        settingsMenu: preferences.saduSettingsMenu,
        volumeBar: preferences.saduVolumeBar,
      };
      if (!tvSystem().samsungFeatures) {
        tvSystem().configureRemote?.({ ...remote, keyboard: preferences.saduKeyboard });
        return;
      }
      return untilTaken("Watcher options", () =>
        configureSaduWatcherOptions({
          ...remote,
          closeHours: preferences.saduBackgroundCloseHours,
          idleOverHdmi: preferences.saduIdleOverHdmi,
          remoteRemap: preferences.saduRemoteRemap,
        }),
      );
    }, [
      preferences.saduAwayHours,
      preferences.saduBackgroundCloseHours,
      preferences.saduGlassClarity,
      preferences.saduIdleOverHdmi,
      preferences.saduKeyboard,
      preferences.saduRemoteRemap,
      preferences.saduSettingsMenu,
      preferences.saduVolumeBar,
    ]);
    const sleepAt = preferences.saduSleep?.at ?? null;
    const sleepSent = useRef<number | null | undefined>(sleepAt);
    useEffect(() => {
      // Only a choice made now is sent: a Home that starts again (after the TV was turned off) must not arm a
      // timer the watcher already dropped.
      if (sleepSent.current === sleepAt) {
        return;
      }
      // Until the TV answers nobody knows which one it holds: a choice taken back meanwhile has to be sent as well.
      sleepSent.current = undefined;
      return untilTaken(
        "Sleep timer",
        () => setSaduSleepTimer(sleepAt),
        () => {
          sleepSent.current = sleepAt;
        },
      );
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
        if (!idle && inCardSettings()) {
          // They stand in the card and take the keys themselves (settings/CardSettings).
          return;
        }
        event.stopImmediatePropagation();
        event.preventDefault();
        const back = event.key === "Escape" || event.keyCode === 10009;
        if (idle) {
          wake();
        } else if (event.repeat && (back || event.key === "Enter")) {
          // Held down it is still one press: the one that led out of the settings must not close the card as well.
          return;
        } else if (back) {
          // Inside the match sheet Back first returns one step (a player, a team, another game).
          if (teamSlot(card) < 0 || !matchKeys.current?.("Escape")) {
            onClose();
          }
        } else if (teamSlot(card) >= 0) {
          matchKeys.current?.(event.key);
        } else if (event.key === "ArrowDown" && settings === "seen") {
          setSettings("entered");
        } else {
          stepCard(event.key);
        }
      };
      window.addEventListener("keydown", handle, true);
      return () => window.removeEventListener("keydown", handle, true);
    }, [card, idle, onClose, settings, wake, endIdle]);

    // Android's Home key never reaches the page as a key (MainActivity.onNewIntent).
    useEffect(() => {
      if (!card) {
        return;
      }
      window.addEventListener("sdu-home", onClose);
      return () => window.removeEventListener("sdu-home", onClose);
    }, [card, onClose]);

    return (
      <>
        <section
          class={styles.dashboard}
          data-cameras={cameras.length || unlinked ? preferences.saduCameraPlace : undefined}
          aria-label={t("sadu.dashboard")}
          aria-hidden={!visible}
        >
          <div class={styles.left}>
            {preferences.saduShowPrayer && (
              <HomeControl
                env={env}
                registered={visible}
                controlKey="sadu-prayer"
                className={styles.card + " " + styles.prayer + (tall ? " " + styles.tall : "")}
                title={titleOf("sadu-prayer")}
              >
                <PrayerSummary active={visible && pageVisible && !idle && !card} tall={tall} />
              </HomeControl>
            )}
          </div>
          {(cameras.length > 0 || unlinked) && (
            <CamerasCard
              status={recorder.status}
              env={env}
              cameras={cameras}
              names={preferences.saduCameraNames}
              place={preferences.saduCameraPlace}
              visible={visible}
              active={visible && pageVisible && !idle && !card && camera === undefined && !covered}
            />
          )}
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
                    <small class={styles.weatherRange}>
                      {t("sadu.between", {
                        high: Math.round(data.weather.daily.temperature_2m_max[0]) + "°",
                        low: Math.round(data.weather.daily.temperature_2m_min[0]) + "°",
                      })}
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
                const off = calledOff(match);
                const live = status?.type?.state === "in" && !off;
                const ended = status?.type?.state === "post" && !off;
                const penalties = ended ? penaltiesOf(teams) : undefined;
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
                              <strong>
                                <bdi>{teamName(team.team.displayName, team.team.id)}</bdi>
                              </strong>
                            </span>
                          </>
                        ))}
                        {!teams.length && <span class={styles.matchesNote}>{matchesNote(row)}</span>}
                      </span>
                      <span class={styles.kickoff}>
                        <span class={styles.matchLeague} data-match-league>
                          {league || teamTitle(row)}
                        </span>
                        {off && <span>{t(`sadu.${off}`)}</span>}
                        {ended && !penalties && <span>{t("sadu.elapsed")}</span>}
                        {penalties && (
                          <span data-match-penalties>
                            {t("sadu.shootout")} <bdi>{penalties[0]}</bdi>
                            {" – "}
                            <bdi>{penalties[1]}</bdi>
                          </span>
                        )}
                        {match && !live && !ended && !off && (
                          <MatchKickoff
                            date={match.date}
                            hour={timeKnown(match)}
                            now={now}
                            active={visible && pageVisible && !idle && !card}
                          />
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
        {camera !== undefined && cameras.length > 0 && (
          <CamerasPage
            cameras={cameras}
            names={preferences.saduCameraNames}
            first={camera}
            now={now}
            onClose={closeCamera}
            onSetting={(open) => {
              setting.current = open;
            }}
          />
        )}
        <DetailSheet
          open={Boolean(card)}
          kind={shown}
          origin={shown ? env.nodes.get(shown) : undefined}
          label={shown ? titleOf(shown) : ""}
          beside={settings !== undefined && besideOf(shown) !== undefined}
          onBroken={onClose}
          onClosed={() => {
            setShown(undefined);
            setSettings(undefined);
          }}
        >
          {shown && teamSlot(shown) < 0 && (
            <div class={styles.heading}>
              <div>
                <h2>{titleOf(shown)}</h2>
                {shown !== CAMERA_SETUP_KEY && (
                  <span class={styles.subtitle}>
                    {shown === "sadu-prayer" ? saduCityName() + " · " + formatHijri(now) : formatFullDate(now)}
                  </span>
                )}
              </div>
              <div class={styles.ways}>
                {besideOf(shown) && (
                  <CardSettings
                    button={way}
                    open={settings !== undefined}
                    onPress={() => setSettings(settings ? undefined : "entered")}
                  />
                )}
                <button ref={close} class={styles.back} data-card-stop="out" onClick={onClose}>
                  {t("sadu.back")}
                </button>
              </div>
            </div>
          )}
          {shown && teamSlot(shown) < 0 && <i class={styles.cutBand} aria-hidden="true" />}
          {shown === "sadu-prayer" && <PrayerDetails now={now} active={Boolean(card) && pageVisible} />}
          {shown === "sadu-weather" &&
            (data.weather ? (
              <WeatherDetails weather={data.weather} now={now} alert={alertText || undefined} />
            ) : (
              <p>{t("sadu.weatherPending")}</p>
            ))}
          {(settings || settingsSoon) && besideOf(shown) && (
            <CardSettingsPlace
              section={besideOf(shown) ?? "prayer"}
              class={styles.settings}
              hidden={!settings}
              entered={settings === "entered" && Boolean(card)}
              onLeave={leaveSettings}
            />
          )}
          {shown === CAMERA_SETUP_KEY && (
            <CardSettingsPlace
              section="cameras"
              class={styles.setup}
              entered={settings === "entered" && Boolean(card)}
              onLeave={leaveSettings}
            />
          )}
          {teamSlot(shown) >= 0 && (
            <MatchCenter
              // Another team is another sheet: its own game, its own tab.
              key={shown}
              keys={matchKeys}
              // He may have dropped this team in the settings of the sheet.
              team={preferences.saduTeams[Math.min(teamSlot(shown), preferences.saduTeams.length - 1)]}
              upcoming={fixtures[teamSlot(shown)] ?? []}
              unknown={!data.fixtures || data.unknown?.[teamSlot(shown)]}
              first={rows[teamSlot(shown)]?.id}
            />
          )}
        </DetailSheet>
        <PrayerCall plan={plan} onCalling={setCalling} />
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
