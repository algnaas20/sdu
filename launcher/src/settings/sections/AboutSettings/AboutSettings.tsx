import { DownloadCloud, RefreshCw } from "lucide-preact";
import { useEffect } from "preact/hooks";

import type { LauncherUpdateCheck, LauncherUpdateInstall } from "../../../contracts/updates";
import { useStore } from "../../../shared/hooks/useStore";
import type { MessageKey } from "../../../shared/i18n/catalogues";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { Name } from "../../../shared/mark/Name";
import { SDU_REPOSITORY } from "../../../shared/sduVersion";
import { tvSystem } from "../../../shared/tvSystem";
import { ChoiceGroup } from "../../components/ChoiceGroup";
import { ChoiceOption } from "../../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../../components/ControlGroup/ControlGroup";
import { SettingsField } from "../../components/SettingsField/SettingsField";
import { SettingsGroup } from "../../components/SettingsGroup/SettingsGroup";
import { SettingsHint } from "../../components/SettingsHint/SettingsHint";
import { useSettingsEnvironment } from "../../hooks/useSettingsEnvironment";

import styles from "./AboutSettings.module.css";

const projectUrl = "github.com/" + SDU_REPOSITORY;

const MODES = [
  { value: "manual", labelKey: "sadu.updateModeManual" },
  { value: "auto", labelKey: "sadu.updateModeAuto" },
] as const;

const CHECK_MESSAGES: Readonly<Record<LauncherUpdateCheck, MessageKey | null>> = {
  idle: null,
  checking: "settings.about.checking",
  current: "settings.about.upToDate",
  failed: "settings.about.checkFailed",
};
const INSTALL_MESSAGES: Readonly<Record<LauncherUpdateInstall, MessageKey | null>> = {
  none: null,
  ready: null,
  unavailable: "sadu.updateUnavailable",
  downloading: "sadu.updateDownloading",
  installing: "sadu.updateInstalling",
  failed: "sadu.updateFailed",
  notallowed: "sadu.updateNotAllowedHint",
  pconly: "sadu.updateNeedsPcHint",
};

// SDU version, its repository and one update button: «البحث عن تحديثات», or «تحديث إلى X» once a newer release
// is known (it downloads if needed, then installs on the TV), and the choice of manual or automatic installs. Opening this page marks the update as
// read, which clears the gear dot on Home; the Home label stays until the update is installed.
export const AboutSettings = ({ active }: { active: boolean }) => {
  const { updates, drawer, settings } = useSettingsEnvironment();
  const { saduUpdateMode } = useStore(settings);
  const { t } = useTranslation();
  const { check, install, installedVersion, latestVersion, unread } = useStore(updates);
  const installable = Boolean(latestVersion) && install !== "unavailable" && install !== "pconly";
  const busy = check === "checking" || install === "downloading" || install === "installing";
  const message = latestVersion ? INSTALL_MESSAGES[install] : CHECK_MESSAGES[check];
  const state = useStore(drawer);
  useEffect(() => {
    // Reopening Settings can collapse the drawer before this effect runs.
    if (active && unread && state.category === "system" && state.expanded && drawer.getSnapshot() === state) {
      updates.acknowledge();
    }
  }, [active, drawer, state, unread, updates]);
  return (
    <>
      <div class={styles.name}>
        <Name alive={active} label={t("sadu.brand")} />
      </div>
      <SettingsGroup>
        <SettingsField
          title={t("sadu.aboutVersion") + " " + installedVersion}
          description={t("settings.about.licenseValue") + " · " + projectUrl}
          icon={RefreshCw}
          detailsHidden={!message}
          details={
            <SettingsHint class={styles.checkStatus} role="status" data-update-install={install} hidden={!message}>
              {message && t(message, { version: latestVersion ?? "" })}
            </SettingsHint>
          }
        >
          <ControlGroup id="about-update-actions">
            <ChoiceOption
              id="about:update"
              inline
              busy={busy}
              disabled={busy}
              onSelect={installable ? updates.install : updates.checkNow}
            >
              {installable
                ? t("sadu.updateInstall", { version: latestVersion ?? "" })
                : t("settings.about.checkForUpdates")}
            </ChoiceOption>
          </ControlGroup>
        </SettingsField>
        {!tvSystem().updates?.byComputer && (
          <SettingsField title={t("sadu.updateMode")} description={t("sadu.updateModeHint")} icon={DownloadCloud}>
            <ChoiceGroup
              id="update-mode"
              label={t("sadu.updateMode")}
              value={saduUpdateMode}
              options={MODES}
              onSelect={(mode) => settings.update({ saduUpdateMode: mode })}
            />
          </SettingsField>
        )}
      </SettingsGroup>
    </>
  );
};
