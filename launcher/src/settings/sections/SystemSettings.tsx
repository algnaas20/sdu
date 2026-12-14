import { useTranslation } from "../../shared/i18n/useTranslation";
import { SettingsField } from "../components/SettingsField/SettingsField";
import { SettingsToggle } from "../components/SettingsToggle/SettingsToggle";
import type { SettingsSectionProps } from "../types";

export const SystemSettings = ({ settings, actions }: SettingsSectionProps) => {
  const { t } = useTranslation();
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
    </>
  );
};
