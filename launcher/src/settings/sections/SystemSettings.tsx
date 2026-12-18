import { useEffect, useState } from "preact/hooks";

import type { SaduHealth } from "../../platform/tizen/saduMaintenance";
import { freeSaduMemory, readSaduHealth } from "../../platform/tizen/saduMaintenance";
import { SADU_CLOSE_HOURS } from "../../services/preferences/normalizeSettings";
import { useTranslation } from "../../shared/i18n/useTranslation";
import { ChoiceGroup } from "../components/ChoiceGroup";
import { ChoiceOption } from "../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../components/ControlGroup/ControlGroup";
import { SettingsField } from "../components/SettingsField/SettingsField";
import { SettingsHint } from "../components/SettingsHint/SettingsHint";
import { SettingsToggle } from "../components/SettingsToggle/SettingsToggle";
import { useSettingsEnvironment } from "../hooks/useSettingsEnvironment";
import type { SettingsSectionProps } from "../types";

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
    let current = true;
    void readSaduHealth().then((next) => current && setHealth(next ?? null));
    return () => {
      current = false;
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
  const healthText = () => {
    if (health === undefined) {
      return t("sadu.healthReading");
    }
    if (health === null) {
      return t("sadu.healthUnavailable");
    }
    const parts = [
      t("sadu.healthSummary", { available: health.availableMb, total: health.totalMb, apps: health.background.length }),
      t(health.watcher ? "sadu.watcherRunning" : "sadu.watcherStopped"),
    ];
    if (typeof freeing === "object") {
      parts.push(t("sadu.memoryFreed", { count: freeing.closed, mb: freeing.freedMb }));
    }
    return parts.join(" · ");
  };
  const closeOptions = SADU_CLOSE_HOURS.map((hours) => ({
    value: String(hours),
    labelKey: hours ? (`sadu.close${hours}` as const) : ("sadu.closeNever" as const),
  }));
  return (
    <>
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
      <SettingsField
        title={t("sadu.systemHealth")}
        topAligned
        details={
          <SettingsHint role="status" data-sadu-health>
            {healthText()}
          </SettingsHint>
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
    </>
  );
};
