import { CircleArrowDown } from "lucide-preact";
import { useEffect } from "preact/hooks";

import type { LauncherUpdateInstall } from "../../../contracts/updates";
import { useStoreSelector } from "../../../shared/hooks/useStore";
import type { MessageKey } from "../../../shared/i18n/catalogues";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { Icon } from "../../../shared/icons/Icon/Icon";
import { openSettingsAt } from "../../../shared/settingsAt";
import type { HomeEnvironment } from "../../types";
import { HomeControl } from "../HomeControl/HomeControl";

import styles from "./HomeHeader.module.css";

export const UPDATE_KEY = "sdu-update";
export const UPDATE_EVENT = "sdu-update-install";

// States in which OK on the label installs, or tries again.
const PRESSABLE: readonly LauncherUpdateInstall[] = ["none", "ready", "downloading", "failed", "notallowed"];
// States the label keeps telling after About was read.
const TELLING: readonly LauncherUpdateInstall[] = [
  "downloading",
  "failed",
  "installing",
  "notallowed",
  "pconly",
  "ready",
];
const TEXT: Record<LauncherUpdateInstall, MessageKey> = {
  none: "settings.about.updateVersion",
  unavailable: "settings.about.updateVersion",
  downloading: "sadu.updateDownloading",
  ready: "sadu.updateReady",
  installing: "sadu.updateInstalling",
  failed: "sadu.updateFailed",
  notallowed: "sadu.updateNotAllowed",
  pconly: "sadu.updateNeedsPc",
};

/**
 * A newer SDU release shows as a still label between the gear and the Samsung button. It is a stop of the remote whatever
 * it says: OK installs the update as soon as it is there (Home closes and opens again), and where OK cannot do that it
 * opens the page that tells more. Until 1.2.9 the remote jumped over it while it was still downloading, and the owner
 * took that for a fault.
 * No animation, blur or shadow: nothing in it moves or needs its own layer, and it re-renders only when the
 * version or the state changes.
 */
export const SaduUpdateNotice = ({ env }: { env: HomeEnvironment }) => {
  const { t } = useTranslation();
  const updates = env.updates;
  const version = useStoreSelector(updates, (state) =>
    state.latestVersion && (state.unread || TELLING.includes(state.install))
      ? state.latestVersion
      : null,
  );
  const install = useStoreSelector(updates, (state) => state.install);
  const pressable = PRESSABLE.includes(install);
  useEffect(() => {
    if (!version) {
      return;
    }
    const press = () => (pressable ? updates.install() : openSettingsAt({ category: "system" }));
    window.addEventListener(UPDATE_EVENT, press);
    return () => window.removeEventListener(UPDATE_EVENT, press);
  }, [pressable, updates, version]);
  if (!version) {
    return null;
  }
  const text = t(TEXT[install], { version });
  return (
    <HomeControl
      env={env}
      id={UPDATE_KEY}
      controlKey={UPDATE_KEY}
      className={styles.updateNotice}
      preserveSelection
      title={text}
      dataAttributes={{ "data-home-update-label": true, "data-update-state": install }}
      onActivate={() => window.dispatchEvent(new CustomEvent(UPDATE_EVENT))}
    >
      <Icon icon={CircleArrowDown} />
      <span>{text}</span>
    </HomeControl>
  );
};
