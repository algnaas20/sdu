import { CircleArrowDown } from "lucide-preact";
import { useEffect } from "preact/hooks";

import type { LauncherUpdateInstall } from "../../../contracts/updates";
import { useStoreSelector } from "../../../shared/hooks/useStore";
import type { MessageKey } from "../../../shared/i18n/catalogues";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { Icon } from "../../../shared/icons/Icon/Icon";
import type { HomeEnvironment } from "../../types";
import { HomeControl } from "../HomeControl/HomeControl";

import styles from "./HomeHeader.module.css";

export const UPDATE_KEY = "sdu-update";
export const UPDATE_EVENT = "sdu-update-install";

// States in which OK on the label does something (install, try again) or that follow such a press.
const PRESSABLE: readonly LauncherUpdateInstall[] = ["ready", "installing", "failed", "notallowed"];
// States the label keeps telling after About was read, without OK doing anything.
const TELLING: readonly LauncherUpdateInstall[] = ["downloading", "pconly"];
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
 * A newer SDU release shows as a still label between the gear and the Samsung button. While the TV downloads it
 * the label only tells; once it is ready it joins the header row, and OK on it installs the update (Home closes
 * and opens again). A release that only the PC can install keeps a plain label. Without a root shell it stays the plain «يتوفر تحديث» until About is opened.
 * No animation, blur or shadow: nothing in it moves or needs its own layer, and it re-renders only when the
 * version or the state changes.
 */
export const SaduUpdateNotice = ({ env }: { env: HomeEnvironment }) => {
  const { t } = useTranslation();
  const updates = env.updates;
  const version = useStoreSelector(updates, (state) =>
    state.latestVersion && (state.unread || PRESSABLE.includes(state.install) || TELLING.includes(state.install))
      ? state.latestVersion
      : null,
  );
  const install = useStoreSelector(updates, (state) => state.install);
  // The remote's focus stays on the label after OK starts a download, so it never lands on a key that is gone.
  const selected = useStoreSelector(env.state, (state) => state.selected === UPDATE_KEY);
  const pressable = Boolean(version) && PRESSABLE.includes(install);
  const control = pressable || (Boolean(version) && selected);
  useEffect(() => {
    if (!pressable) {
      return;
    }
    const press = () => updates.install();
    window.addEventListener(UPDATE_EVENT, press);
    return () => window.removeEventListener(UPDATE_EVENT, press);
  }, [pressable, updates]);
  if (!version) {
    return null;
  }
  const text = t(TEXT[install], { version });
  const content = (
    <>
      <Icon icon={CircleArrowDown} />
      <span>{text}</span>
    </>
  );
  if (!control) {
    return (
      <div class={styles.updateNotice} data-home-update-label data-update-state={install} role="status">
        {content}
      </div>
    );
  }
  return (
    <HomeControl
      env={env}
      id={UPDATE_KEY}
      controlKey={UPDATE_KEY}
      className={styles.updateNotice}
      preserveSelection
      title={text}
      dataAttributes={{ "data-home-update-label": true, "data-update-state": install }}
      onActivate={() => updates.install()}
    >
      {content}
    </HomeControl>
  );
};
