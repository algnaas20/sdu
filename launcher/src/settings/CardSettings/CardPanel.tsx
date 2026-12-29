import { useLayoutEffect } from "preact/hooks";

import type { CardSettingsPlace } from "../../shared/cardSettings";
import { useStore } from "../../shared/hooks/useStore";
import { useTranslation } from "../../shared/i18n/useTranslation";
import { useSettingsEnvironment } from "../hooks/useSettingsEnvironment";
import { walkRows } from "../hooks/walkRows";
import ground from "../layout/ground.module.css";
import { SettingsHelp } from "../layout/SettingsHelp/SettingsHelp";
import { CameraSettings } from "../sections/cameras/CameraSettings";
import { MatchSettings } from "../sections/MatchSettings";
import { PrayerSettings } from "../sections/PrayerSettings";
import { WeatherCardSettings } from "../sections/WeatherCardSettings";

import styles from "./CardPanel.module.css";
import type { CardListen } from "./createCardEnvironment";

const TITLES = {
  cameras: "gear.cameras",
  matches: "gear.matches",
  prayer: "gear.prayer",
  weather: "gear.weather",
} as const;

/** What belongs to one card, as rows; the remote stands in them while the card says so. */
export const CardPanel = ({
  listen,
  place: { entered, leave, section },
}: {
  listen: CardListen;
  place: CardSettingsPlace;
}) => {
  const {
    actions,
    bridge,
    categoryContent,
    categoryScroll,
    inventory,
    navigation,
    services,
    settings: store,
  } = useSettingsEnvironment();
  const { t } = useTranslation();
  const settings = useStore(store);
  const { apps } = useStore(inventory);
  const scopeRevision = useStore(bridge.inputScope);
  useLayoutEffect(() => {
    navigation.setScope?.(categoryContent.current);
    if (!entered) {
      navigation.clear();
      return;
    }
    navigation.reset(navigation.firstKey(categoryContent.current ?? undefined) ?? "");
    navigation.focus();
    const deaf = listen((code, event) => walkRows(navigation, services.config.KEY, code, event, leave));
    const back = () => {
      if (!document.hidden) {
        // Home takes the focus when the page is seen again; the remote still stands here.
        window.setTimeout(() => navigation.focus(), 0);
      }
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      deaf();
    };
  }, [categoryContent, entered, leave, listen, navigation, services]);
  useLayoutEffect(() => {
    // A choice may add rows or take some away; a field that is written in keeps the focus.
    navigation.invalidate();
    if (entered && bridge.inputScope.getPath().length === 1) {
      navigation.focus();
    }
  }, [apps, bridge, entered, navigation, scopeRevision, settings]);
  const describeApp = { apps, describeApp: services.describeApp };
  return (
    // A ground of its own: the filled light of the match sheet stays outside, the rows here wear the line as in the gear.
    <div ref={categoryContent} class={ground.ground + " " + styles.panel} data-focus-ground="">
      <h3 class={styles.title}>{t(TITLES[section])}</h3>
      <div ref={categoryScroll} class={styles.scroll}>
        <div class={styles.pane} data-section-pane={section}>
          {section === "prayer" && (
            <PrayerSettings settings={settings} actions={actions} active={entered} {...describeApp} />
          )}
          {section === "weather" && <WeatherCardSettings settings={settings} actions={actions} active={entered} />}
          {section === "matches" && (
            <MatchSettings settings={settings} actions={actions} active={entered} {...describeApp} />
          )}
          {section === "cameras" && <CameraSettings settings={settings} active={entered} {...describeApp} />}
        </div>
      </div>
      <SettingsHelp />
    </div>
  );
};
