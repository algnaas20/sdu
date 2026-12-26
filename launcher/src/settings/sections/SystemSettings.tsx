import { Activity, AppWindow, Gauge, Grid2x2, Keyboard, PanelRight, SlidersHorizontal, Volume2 } from "lucide-preact";
import { useEffect, useState } from "preact/hooks";

import { freeSaduMemory, readSaduHealth } from "../../platform/tizen/saduMaintenance";
import { SADU_CLOSE_HOURS } from "../../services/preferences/normalizeSettings";
import { useTranslation } from "../../shared/i18n/useTranslation";
import { type TvHealth, tvSystem } from "../../shared/tvSystem";
import { ChoiceGroup } from "../components/ChoiceGroup";
import { ChoiceOption } from "../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../components/ControlGroup/ControlGroup";
import { SettingsField } from "../components/SettingsField/SettingsField";
import { SettingsGroup } from "../components/SettingsGroup/SettingsGroup";
import { SettingsToggle } from "../components/SettingsToggle/SettingsToggle";
import { useSettingsEnvironment } from "../hooks/useSettingsEnvironment";
import type { SettingsSectionProps } from "../types";

import { IdlePermission } from "./IdlePermission";
import styles from "./SystemSettings.module.css";

type Freeing = "idle" | "busy" | { closed: number; freedMb: number };

// Samsung reads its status through the root shell; another TV brings its own reader (shared/tvSystem.ts).
const readHealth = () => (tvSystem().readHealth ?? readSaduHealth)();
const freeMemory = () => {
  const system = tvSystem();
  return system.samsungFeatures ? freeSaduMemory : system.freeMemory;
};

export const SystemSettings = ({ settings, actions, active }: SettingsSectionProps & { active: boolean }) => {
  const { t } = useTranslation();
  const environment = useSettingsEnvironment();
  const [health, setHealth] = useState<TvHealth | null | undefined>(undefined);
  const [freeing, setFreeing] = useState<Freeing>("idle");
  useEffect(() => {
    if (!active) {
      return;
    }
    // Read now and every 5 s while the page is open (one root call each, about 1 s for the processor reading).
    let current = true;
    const read = () => {
      // Settings may stay open behind an app: nobody reads it there.
      if (!document.hidden) {
        void readHealth().then((next) => current && setHealth(next ?? null));
      }
    };
    read();
    const timer = window.setInterval(read, 5000);
    return () => {
      current = false;
      window.clearInterval(timer);
    };
  }, [active]);
  const free = async () => {
    if (!health || freeing === "busy") {
      return;
    }
    const close = freeMemory();
    if (!close) {
      return;
    }
    setFreeing("busy");
    const closed = await close(health.background ?? []);
    const next = await readHealth();
    setHealth(next ?? null);
    setFreeing({ closed, freedMb: next ? Math.max(0, next.availableMb - health.availableMb) : 0 });
  };
  const healthLines = () => {
    if (health === undefined) {
      return [t("sadu.healthReading")];
    }
    if (health === null) {
      return [t("sadu.healthUnavailable")];
    }
    const lines = [
      t("sadu.healthCpu", { cpu: health.cpu ?? "-" }),
      t("sadu.healthMemory", { available: health.availableMb, total: health.totalMb }),
      t("sadu.healthApps", { apps: health.background?.length ?? "-" }),
    ];
    if (health.watcher !== undefined) {
      lines.push(t(health.watcher ? "sadu.watcherRunning" : "sadu.watcherStopped"));
    }
    if (typeof freeing === "object") {
      lines.push(t("sadu.memoryFreed", { count: freeing.closed, mb: freeing.freedMb }));
    }
    return lines;
  };
  const closeOptions = SADU_CLOSE_HOURS.map((hours) => ({
    value: String(hours),
    labelKey: hours ? (`sadu.close${hours}` as const) : ("sadu.closeNever" as const),
  }));
  const samsung = tvSystem().samsungFeatures;
  return (
    <>
      {/* First on the page: on the TV a status at the bottom wrapped below the panel's edge, out of reach. */}
      <SettingsGroup>
        <SettingsField
          title={t("sadu.systemHealth")}
          icon={Activity}
          status={
            <span role="status" data-sadu-health>
              {healthLines().map((line) => (
                <span key={line} class={styles.healthLine}>
                  {line}
                </span>
              ))}
            </span>
          }
        >
          {freeMemory() && (
            <ControlGroup id="system-health-actions">
              <ChoiceOption
                id="system:free-memory"
                inline
                busy={freeing === "busy"}
                disabled={!health || freeing === "busy" || !health.background?.length}
                onSelect={() => void free()}
              >
                {t("sadu.freeMemory")}
              </ChoiceOption>
            </ControlGroup>
          )}
        </SettingsField>
      </SettingsGroup>
      <SettingsGroup pairs>
        {(samsung || tvSystem().configureRemote) && (
          <>
            <SettingsField
              title={t("sadu.settingsMenu")}
              description={t(samsung ? "sadu.settingsMenuHint" : "sadu.settingsMenuHintAndroid")}
              icon={PanelRight}
              on={settings.saduSettingsMenu}
            >
              <SettingsToggle
                focusKey="sadu-settings-menu"
                label={t("sadu.settingsMenu")}
                checked={settings.saduSettingsMenu}
                onChange={(saduSettingsMenu) => environment.settings.update({ saduSettingsMenu })}
              />
            </SettingsField>
            <SettingsField
              title={t("sadu.volumeBar")}
              description={t("sadu.volumeBarHint")}
              icon={Volume2}
              on={settings.saduVolumeBar}
            >
              <SettingsToggle
                focusKey="sadu-volume-bar"
                label={t("sadu.volumeBar")}
                checked={settings.saduVolumeBar}
                onChange={(saduVolumeBar) => environment.settings.update({ saduVolumeBar })}
              />
            </SettingsField>
          </>
        )}
        <SettingsField
          title={t("sadu.keyboard")}
          description={t(tvSystem().configureRemote ? "sadu.keyboardHintAndroid" : "sadu.keyboardHint")}
          icon={Keyboard}
          on={settings.saduKeyboard}
        >
          <SettingsToggle
            focusKey="sadu-keyboard"
            label={t("sadu.keyboard")}
            checked={settings.saduKeyboard}
            onChange={(saduKeyboard) => environment.settings.update({ saduKeyboard })}
          />
        </SettingsField>
        {samsung && (
          <>
            <SettingsField
              title={t("sadu.appProfiles")}
              description={t("sadu.appProfilesHint")}
              icon={SlidersHorizontal}
              on={settings.saduAppProfilesEnabled}
            >
              <SettingsToggle
                focusKey="app-profiles"
                label={t("sadu.appProfiles")}
                checked={settings.saduAppProfilesEnabled}
                onChange={actions.setSaduAppProfilesEnabled}
              />
            </SettingsField>
            {/* The remote's app keys and the closing of left apps run in the Samsung watcher. */}
            <SettingsField
              title={t("sadu.remoteRemap")}
              description={t("sadu.remoteRemapHint")}
              icon={Grid2x2}
              on={settings.saduRemoteRemap}
            >
              <SettingsToggle
                focusKey="sadu-remote-remap"
                label={t("sadu.remoteRemap")}
                checked={settings.saduRemoteRemap}
                onChange={(saduRemoteRemap) => environment.settings.update({ saduRemoteRemap })}
              />
            </SettingsField>
          </>
        )}
        <SettingsField
          title={t("appearance.performanceMode")}
          description={t("sadu.performanceHint")}
          icon={Gauge}
          on={settings.performanceMode}
        >
          <SettingsToggle
            focusKey="performance-mode"
            label={t("appearance.performanceMode")}
            checked={settings.performanceMode}
            onChange={actions.setPerformanceMode}
          />
        </SettingsField>
      </SettingsGroup>
      {/* Android lets SDU hear these keys only once the owner has allowed it. */}
      {!samsung && tvSystem().configureRemote && <IdlePermission titleKey="sadu.keysAllow" />}
      {samsung && (
        <SettingsGroup>
          <SettingsField title={t("sadu.backgroundClose")} description={t("sadu.backgroundCloseHint")} icon={AppWindow}>
            <ChoiceGroup
              id="background-close"
              label={t("sadu.backgroundClose")}
              value={String(settings.saduBackgroundCloseHours)}
              options={closeOptions}
              onSelect={(hours) => environment.settings.update({ saduBackgroundCloseHours: Number(hours) })}
            />
          </SettingsField>
        </SettingsGroup>
      )}
    </>
  );
};
