import { House, Settings } from "lucide-preact";

import { useStore, useStoreSelector } from "../../../shared/hooks/useStore";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { Icon } from "../../../shared/icons/Icon/Icon";
import { GlassSurface } from "../../../shared/turaif/GlassSurface/GlassSurface";
import type { HomeEnvironment } from "../../types";
import { HomeControl } from "../HomeControl/HomeControl";

import styles from "./HomeHeader.module.css";
import { SaduClock } from "./SaduClock";
import { SaduUpdateNotice } from "./SaduUpdateNotice";

export const HomeHeader = ({ env }: { env: HomeEnvironment }) => {
  const { t } = useTranslation();
  const active = useStoreSelector(env.state, (state) => state.active);
  const { unread } = useStore(env.updates);
  const settings = useStore(env.settings);
  const settingsTitle = t(unread ? "settings.about.homeNotice" : "common.settings");
  return (
    <header
      class={styles.header}
      data-home-header
      data-sadu-home="true"
      data-expanded={settings.clockLayout === "custom" ? "true" : "false"}
      data-clock-position={settings.clockPosition}
      aria-hidden={!active}
    >
      <SaduClock env={env} />
      <div class={styles.shortcuts} data-header-shortcuts>
        <HomeControl
          env={env}
          id="gear"
          controlKey="gear"
          className={styles.shortcut}
          preserveSelection
          title={settingsTitle}
        >
          <GlassSurface />
          <Icon icon={Settings} />
          {unread && <span class={styles.notice} data-home-update-notice aria-hidden="true" />}
        </HomeControl>
        <SaduUpdateNotice env={env} />
        <HomeControl
          env={env}
          id="samsung-home-shortcut"
          controlKey="samsung-home-shortcut"
          className={styles.shortcut + " " + styles.nativeShortcut}
          title={t("common.samsungHome")}
        >
          <GlassSurface />
          <Icon icon={House} />
          <span>{t("sadu.samsung")}</span>
        </HomeControl>
      </div>
    </header>
  );
};
