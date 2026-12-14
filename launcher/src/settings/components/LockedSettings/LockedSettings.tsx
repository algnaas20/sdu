import type { ComponentChildren } from "preact";

import { useTranslation } from "../../../shared/i18n/useTranslation";

import { SettingsLocked } from "./context";
import styles from "./LockedSettings.module.css";

export const LockedSettings = ({ children }: { children: ComponentChildren }) => {
  const { t } = useTranslation();
  return (
    <SettingsLocked.Provider value={true}>
      <fieldset disabled class={styles.locked} data-settings-locked>
        <legend class={styles.reason}>{t("sadu.lockedSettings")}</legend>
        {children}
      </fieldset>
    </SettingsLocked.Provider>
  );
};
