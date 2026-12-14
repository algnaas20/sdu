import { useTranslation } from "../../shared/i18n/useTranslation";
import { ChoiceGroup } from "../components/ChoiceGroup";
import { SettingsField } from "../components/SettingsField/SettingsField";
import { SettingsToggle } from "../components/SettingsToggle/SettingsToggle";
import type { SettingsSectionProps } from "../types";
const DURATIONS = [
  { value: "1", labelKey: "sadu.idleOneMinute" },
  { value: "2", labelKey: "sadu.idleTwoMinutes" },
  { value: "5", labelKey: "sadu.idleFiveMinutes" },
  { value: "10", labelKey: "sadu.idleTenMinutes" },
] as const;
export const IdleSettings = ({ settings, actions }: SettingsSectionProps) => {
  const { t } = useTranslation();
  return (
    <>
      <SettingsField title={t("sadu.idleEnabled")} description={t("sadu.idleHint")}>
        <SettingsToggle
          focusKey="sadu-idle-enabled"
          label={t("sadu.idleEnabled")}
          checked={settings.saduIdleEnabled}
          onChange={actions.setSaduIdleEnabled}
        />
      </SettingsField>
      <SettingsField title={t("sadu.idleDelay")}>
        <ChoiceGroup
          id="sadu-idle-duration"
          label={t("sadu.idleDelay")}
          value={String(settings.saduIdleMinutes)}
          options={DURATIONS}
          onSelect={(minutes) => actions.setSaduIdleMinutes(Number(minutes))}
        />
      </SettingsField>
    </>
  );
};
