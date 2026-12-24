import { ArrowUp } from "lucide-preact";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";

import { getHomeLayout } from "../../../shared/homeLayout";
import { useStore, useStoreSelector } from "../../../shared/hooks/useStore";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { Icon } from "../../../shared/icons/Icon/Icon";
import { GlassSurface } from "../../../shared/turaif/GlassSurface/GlassSurface";
import { getHomeLayoutView } from "../../layouts/homeLayoutViews";
import { dockInputs as getDockInputs, inputKey, libraryApps, pinnedApps, SADU_HOME_LIMIT } from "../../saduApps";
import type { HomeEnvironment } from "../../types";
import { AppActionsMenu } from "../AppActionsMenu/AppActionsMenu";
import { AppGrid } from "../AppGrid/AppGrid";
import { ContinueWatchingRow } from "../ContinueWatchingRow/ContinueWatchingRow";
import { HomeControl } from "../HomeControl/HomeControl";
import { HomeDockTitle } from "../HomeDockTitle";
import { HomeFocusIndicator } from "../HomeFocusIndicator/HomeFocusIndicator";
import { HomeHeader } from "../HomeHeader/HomeHeader";
import { InputDock } from "../InputDock/InputDock";
import { dashboardKeys, SaduDashboard } from "../SaduDashboard/SaduDashboard";
import sadu from "../SaduDashboard/SaduDashboard.module.css";
import { Safe } from "../Safe";
import { TuraifBackdrop } from "../TuraifBackdrop/TuraifBackdrop";

import {
  type Bezier,
  bezierToCss,
  type CameraLeg,
  continueEasing,
  DEFAULT_EASING,
  legState,
  parseBezier,
} from "./cameraMotion";
import styles from "./Home.module.css";

interface Props {
  env: HomeEnvironment;
}

export const Home = ({ env }: Props) => {
  const { t } = useTranslation();
  const settings = useStore(env.settings);
  const page = useStoreSelector(env.state, (state) => state.page);
  const root = useRef<HTMLDivElement>(null);
  const active = useStoreSelector(env.state, (state) => state.active);
  const appsEndOffset = useStoreSelector(env.state, (state) => state.appsEndOffset);
  const draft = useStoreSelector(env.state, (state) => state.draft);
  const scroll = useStoreSelector(env.state, (state) => state.scroll);
  const { apps, inputs, items, ready } = useStore(env.inventory);
  const definition = getHomeLayout("standard");
  const { ProgrammeFeature, Sections, rootClass, showProgrammeDetails } = getHomeLayoutView("standard");
  const onHome = page === "home";
  const camera = useRef<Animation>();
  const cameraLeg = useRef<CameraLeg>();
  const cameraTokens = useRef<{ performance: boolean; navigation: number; back: number; easing: Bezier }>();
  useLayoutEffect(() => {
    const rows = env.rows.current;
    if (!rows || typeof rows.animate !== "function") {
      return;
    }
    // Motion tokens change only with performance mode; reading them once avoids a style read on every key.
    if (cameraTokens.current?.performance !== settings.performanceMode) {
      const computed = getComputedStyle(rows);
      const milliseconds = (name: string) => {
        const token = computed.getPropertyValue(name).trim();
        return parseFloat(token) * (token.endsWith("ms") ? 1 : 1000) || 0;
      };
      cameraTokens.current = {
        performance: settings.performanceMode,
        navigation: milliseconds("--motion-duration-sadu-navigation"),
        back: milliseconds("--motion-duration-sadu-return"),
        easing: parseBezier(computed.getPropertyValue("--motion-easing-sadu-navigation")) ?? DEFAULT_EASING,
      };
    }
    const tokens = cameraTokens.current;
    // Tizen 9 (Chromium 120) has document.timeline; older engines keep the browser's own start time.
    // eslint-disable-next-line compat/compat
    const timelineTime = document.timeline?.currentTime;
    const now = timelineTime === null || timelineTime === undefined ? performance.now() : Number(timelineTime);
    const target = -scroll;
    const leg = cameraLeg.current;
    const running = camera.current?.playState === "running" && leg;
    // Continue from where the rows are and how fast they move, never from rest.
    const current = running ? legState(leg, now) : { y: leg ? leg.to : target, v: 0 };
    const distance = target - current.y;
    const base = onHome ? tokens.back : tokens.navigation;
    const duration = onHome ? Math.min(2200, Math.max(base, Math.abs(distance))) : base;
    rows.style.transitionProperty = "opacity";
    if (!base || !Number.isFinite(duration) || Math.abs(distance) < 1) {
      camera.current?.cancel();
      camera.current = undefined;
      cameraLeg.current = { from: target, to: target, start: now, duration: 0, easing: tokens.easing };
      return;
    }
    const easing = continueEasing(tokens.easing, current.v, distance, duration);
    const next = rows.animate(
      [{ transform: "translate3d(0," + current.y + "px,0)" }, { transform: "translate3d(0," + target + "px,0)" }],
      { duration, easing: bezierToCss(easing) },
    );
    // An explicit start time keeps the leg on the shared clock, so the rows do not wait for a commit to move.
    if (timelineTime !== null && timelineTime !== undefined) {
      next.startTime = now;
    }
    camera.current?.cancel();
    camera.current = next;
    cameraLeg.current = { from: current.y, to: target, start: now, duration, easing };
  }, [env, onHome, scroll, settings.performanceMode]);
  useLayoutEffect(() => () => camera.current?.cancel(), []);
  const [card, setCard] = useState<(typeof dashboardKeys)[number]>();
  const closeCard = useCallback(() => {
    setCard(undefined);
    window.requestAnimationFrame(() => env.bridge.focus());
  }, [env]);
  useLayoutEffect(() => {
    const handle = (event: Event) => {
      const key = (event as CustomEvent<string>).detail;
      if (dashboardKeys.includes(key as (typeof dashboardKeys)[number])) {
        setCard(key as (typeof dashboardKeys)[number]);
      }
    };
    window.addEventListener("sadu-card", handle);
    return () => window.removeEventListener("sadu-card", handle);
  }, []);
  useEffect(() => {
    // Android's Home key while SDU is in front: from the list of apps back to the top.
    const top = () => {
      if (env.state.getSnapshot().page !== "home") {
        env.showPage("home");
      }
    };
    window.addEventListener("sdu-home", top);
    return () => window.removeEventListener("sdu-home", top);
  }, [env]);
  const scrollMode = onHome ? definition.scroll : "offset";
  const visibleHome = useMemo(
    () => draft ?? pinnedApps(apps, ready, settings, env.runtime.config.FIREPLACE_ID),
    [apps, draft, ready, settings, env],
  );
  const library = useMemo(() => libraryApps(apps, visibleHome), [apps, visibleHome]);
  const libraryIds = useMemo(() => library.map((app) => app.id), [library]);
  const pinnedSources = useMemo(
    () => getDockInputs(inputs, settings.saduSourcePins, SADU_HOME_LIMIT - visibleHome.length),
    [inputs, settings.saduSourcePins, visibleHome.length],
  );
  const pinnedKeys = useMemo(() => pinnedSources.map((source) => inputKey(source, true)), [pinnedSources]);
  const showContinueWatching = onHome && settings.continueWatching && items.length > 0;
  const atAppsEnd = page === "apps" && scroll === appsEndOffset;
  // A page change always comes from the controller's showPage, which focuses right after it publishes; focusing
  // again here doubled the layout reads and renders on the Home <-> All apps switch.
  const cardOpen = useRef(false);
  cardOpen.current = Boolean(card);
  useLayoutEffect(() => {
    // The remote stands inside an open card: a console that turns on must not pull it out from under it.
    if (!cardOpen.current) {
      env.bridge.focus();
    }
  }, [
    env,
    apps,
    inputs,
    items,
    ready,
    settings.home,
    settings.homeInitialized,
    settings.saduDockCustomized,
    settings.saduSourcePins,
    settings.showWeather,
    settings.saduShowPrayer,
    settings.saduShowMatches,
    draft,
    settings.homeCardColumns,
    settings.homeAppLayout,
    settings.homeLayout,
    settings.continueWatching,
    settings.continueWatchingCoverArt,
    settings.clockLayout,
    settings.aeroClockStyle,
  ]);
  const homeSections = {
    apps: {
      visible: visibleHome.length + pinnedSources.length > 0,
      content: (
        <div
          key="apps"
          class={sadu.dock}
          hidden={!visibleHome.length && !pinnedSources.length}
          data-library={!onHome ? "true" : undefined}
          style={{ "--sadu-dock-count": String(visibleHome.length + pinnedSources.length) }}
        >
          <GlassSurface />
          <HomeDockTitle env={env} apps={apps} sources={pinnedSources} />
          <AppGrid
            env={env}
            ids={visibleHome}
            sources={pinnedSources}
            apps={apps}
            settings={settings}
            page="home"
            shown={true}
            active={active}
            label={t("home.homeApps")}
          />
        </div>
      ),
    },
    continueWatching: {
      visible: showContinueWatching,
      content: (
        <ContinueWatchingRow
          key="continueWatching"
          env={env}
          items={items}
          coverArt={settings.continueWatchingCoverArt}
          showDetails={showProgrammeDetails}
          showHeading={settings.showContinueWatchingHeading}
          visible={showContinueWatching}
        />
      ),
    },
    inputs: {
      visible: inputs.length > 0,
      content: (
        <InputDock
          key="inputs"
          env={env}
          inputs={inputs}
          pins={settings.saduSourcePins}
          pinnedKeys={pinnedKeys}
          visible={true}
          helpVisible={!onHome}
          showHeading={settings.showInputsHeading}
        />
      ),
    },
  };
  return (
    <div
      class={onHome && rootClass ? styles.home + " " + rootClass : styles.home}
      data-home
      ref={root}
      data-performance={settings.performanceMode ? "true" : "false"}
      data-sadu="true"
      data-layout={settings.homeLayout}
      data-scroll-mode={scrollMode}
      data-expanded={settings.clockLayout === "custom" ? "true" : "false"}
    >
      {ProgrammeFeature && showContinueWatching && <ProgrammeFeature env={env} items={items} />}
      <div class={sadu.wallpaper} data-library={!onHome ? "true" : undefined} aria-hidden="true">
        <TuraifBackdrop env={env} />
      </div>
      <HomeHeader env={env} />
      <HomeFocusIndicator env={env} container={root} header blocked={Boolean(card)} layout={visibleHome} />
      <div
        class={styles.viewport}
        data-home-viewport
        ref={env.viewport}
        data-scrolled={scroll > 0 ? "true" : "false"}
        data-at-apps-end={atAppsEnd ? "true" : "false"}
        aria-hidden={!active}
        // Dim only when a panel takes the remote on screen. Leaving for an app also blurs Home; dimming then
        // made the rows fade back in on return, the flash the owner saw after the Home key.
        data-dimmed={!active && !document.hidden ? "true" : undefined}
      >
        <div class={styles.mask} data-home-mask data-scrolled={scroll > 0 && !atAppsEnd ? "true" : "false"}>
          <div
            class={styles.maskContent}
            data-home-mask-content
            data-scrolled={scroll > 0 && !atAppsEnd ? "true" : "false"}
          >
            <main
              id="rows"
              class={styles.rows}
              data-home-content
              data-page={page}
              data-docked="false"
              ref={env.rows}
              style={{ transform: "translate3d(0," + -scroll + "px,0)" }}
            >
              <HomeFocusIndicator env={env} container={env.rows} blocked={Boolean(card)} layout={visibleHome} />
              <div class={styles.page} data-home-page data-page={page} data-docked="false">
                <Safe onBroken={closeCard}>
                  <SaduDashboard env={env} visible={onHome && active} card={card} onClose={closeCard} />
                </Safe>
                <Sections definition={definition} sections={homeSections} />
                {
                  <h1 class={sadu.libraryTitle}>
                    {t("home.allApps")} <small>{library.length}</small>
                  </h1>
                }
                <AppGrid
                  env={env}
                  ids={libraryIds}
                  apps={library}
                  settings={settings}
                  page="apps"
                  shown={true}
                  active={active}
                  label={t("home.allApps")}
                />
                <p id="apps-empty" class={styles.empty} hidden={page === "home" || apps.length > 0}>
                  {t("home.emptyApps")}
                </p>
              </div>
              {library.length > 0 && (
                <HomeControl
                  env={env}
                  controlKey="back-to-top"
                  registered={page === "apps"}
                  dataAttributes={{ "data-library": page === "apps" ? "true" : "false" }}
                  className={styles.backToTop}
                  title={t("home.backToTop")}
                  preserveSelection
                >
                  <Icon icon={ArrowUp} />
                </HomeControl>
              )}
            </main>
          </div>
        </div>
      </div>
      <AppActionsMenu env={env} />
    </div>
  );
};
