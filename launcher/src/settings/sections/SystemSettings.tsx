import { useEffect, useState } from "preact/hooks";

import type { SaduHealth } from "../../platform/tizen/saduMaintenance";
import { freeSaduMemory, readSaduHealth } from "../../platform/tizen/saduMaintenance";
import { SADU_CLOSE_HOURS } from "../../services/preferences/normalizeSettings";
import { useTranslation } from "../../shared/i18n/useTranslation";
import { ChoiceGroup } from "../components/ChoiceGroup";
import { ChoiceOption } from "../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../components/ControlGroup/ControlGroup";
import { SettingsField } from "../components/SettingsField/SettingsField";
import { SettingsToggle } from "../components/SettingsToggle/SettingsToggle";
import { useSettingsEnvironment } from "../hooks/useSettingsEnvironment";
import type { SettingsSectionProps } from "../types";

import styles from "./SystemSettings.module.css";

type Freeing = "idle" | "busy" | { closed: number; freedMb: number };

export const SystemSettings = ({ settings, actions, active }: SettingsSectionProps & { active: boolean }) => {
  const { t } = useTranslation();
  const environment = useSettingsEnvironment();
  const [health, setHealth] = useState<SaduHealth | null | undefined>(undefined);
  const [freeing, setFreeing] = useState<Freeing>("idle");
  useEffect(() => {
    if (!active) {
      return;
    }
    // Read now and every 5 s while the page is open (one root call each, about 1 s for the processor reading).
    let current = true;
    const read = () => void readSaduHealth().then((next) => current && setHealth(next ?? null));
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
    setFreeing("busy");
    const closed = await freeSaduMemory(health.background);
    const next = await readSaduHealth();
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
      t("sadu.healthApps", { apps: health.background.length }),
      t(health.watcher ? "sadu.watcherRunning" : "sadu.watcherStopped"),
    ];
    if (typeof freeing === "object") {
      lines.push(t("sadu.memoryFreed", { count: freeing.closed, mb: freeing.freedMb }));
    }
    return lines;
  };
  const closeOptions = SADU_CLOSE_HOURS.map((hours) => ({
    value: String(hours),
    labelKey: hours ? (`sadu.close${hours}` as const) : ("sadu.closeNever" as const),
  }));
  return (
    <>
      {/* First on the page: on the TV a status at the bottom wrapped below the panel's edge, out of reach. */}
      <SettingsField
        title={t("sadu.systemHealth")}
        topAligned
        description={
          <span role="status" data-sadu-health>
            {healthLines().map((line) => (
              <span key={line} class={styles.healthLine}>
                {line}
              </span>
            ))}
          </span>
        }
      >
        <ControlGroup id="system-health-actions">
          <ChoiceOption
            id="system:free-memory"
            fill
            inline
            busy={freeing === "busy"}
            disabled={!health || freeing === "busy" || health.background.length === 0}
            onSelect={() => void free()}
          >
            {t("sadu.freeMemory")}
          </ChoiceOption>
        </ControlGroup>
      </SettingsField>
      <SettingsField title={t("appearance.performanceMode")} description={t("sadu.performanceHint")}>
        <SettingsToggle
          focusKey="performance-mode"
          label={t("appearance.performanceMode")}
          checked={settings.performanceMode}
          onChange={actions.setPerformanceMode}
        />
      </SettingsField>
      <SettingsField title={t("sadu.appProfiles")} description={t("sadu.appProfilesHint")}>
        <SettingsToggle
          focusKey="app-profiles"
          label={t("sadu.appProfiles")}
          checked={settings.saduAppProfilesEnabled}
          onChange={actions.setSaduAppProfilesEnabled}
        />
      </SettingsField>
      <SettingsField title={t("sadu.remoteRemap")} description={t("sadu.remoteRemapHint")}>
        <SettingsToggle
          focusKey="sadu-remote-remap"
          label={t("sadu.remoteRemap")}
          checked={settings.saduRemoteRemap}
          onChange={(saduRemoteRemap) => environment.settings.update({ saduRemoteRemap })}
        />
      </SettingsField>
      <SettingsField title={t("sadu.backgroundClose")} description={t("sadu.backgroundCloseHint")} topAligned>
        <ChoiceGroup
          id="background-close"
          label={t("sadu.backgroundClose")}
          value={String(settings.saduBackgroundCloseHours)}
          options={closeOptions}
          onSelect={(hours) => environment.settings.update({ saduBackgroundCloseHours: Number(hours) })}
        />
      </SettingsField>
    </>
  );
};
