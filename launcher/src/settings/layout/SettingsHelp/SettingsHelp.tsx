import { ChevronDown, ChevronLeft, ChevronUp } from "lucide-preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";

import { useStore } from "../../../shared/hooks/useStore";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { Icon } from "../../../shared/icons/Icon/Icon";
import { useSettingsNavigationOwner } from "../../hooks/useSettingsNavigationOwner";

import styles from "./SettingsHelp.module.css";

/** The foot of the panel: what the row under the remote does, and otherwise which keys lead where. */
export const SettingsHelp = () => {
  const { t } = useTranslation();
  const navigation = useSettingsNavigationOwner();
  const key = useStore(navigation);
  const [words, setWords] = useState("");
  const help = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // Sections and fields say it themselves; here it is only shown, always at the same place.
    // Among the rows of its own panel: the gear and a card may both have a row of this name.
    const panel = help.current?.parentElement;
    const control = key === undefined ? null : panel?.querySelector(`[data-key="${key.replace(/["\\]/g, "\\$&")}"]`);
    const about = control?.closest("[data-settings-field]")?.querySelector("[data-settings-heading-description]");
    setWords(about?.textContent ?? "");
  }, [key]);
  return (
    <div ref={help} class={styles.help} data-settings-help>
      {words ? (
        <p key={words} class={styles.words}>
          {words}
        </p>
      ) : (
        <>
          <span class={styles.command}>
            <Icon icon={ChevronUp} class={styles.icon} />
            <Icon icon={ChevronDown} class={styles.icon} />
            {t("home.move")}
          </span>
          <span class={styles.command}>{t("settings.drawer.select")}</span>
          <span class={styles.command}>
            <Icon icon={ChevronLeft} class={styles.icon} mirrorInRtl />
            {t("settings.drawer.back")}
          </span>
        </>
      )}
    </div>
  );
};
