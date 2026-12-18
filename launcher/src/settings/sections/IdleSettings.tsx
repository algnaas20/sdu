import { SADU_SLEEP_MINUTES } from "../../services/preferences/normalizeSettings";
import { useTranslation } from "../../shared/i18n/useTranslation";
import { tvSystem } from "../../shared/tvSystem";
import { ChoiceGroup } from "../components/ChoiceGroup";
import { SettingsField } from "../components/SettingsField/SettingsField";
import { SettingsToggle } from "../components/SettingsToggle/SettingsToggle";
import { useSettingsEnvironment } from "../hooks/useSettingsEnvironment";
import type { SettingsSectionProps } from "../types";
const DURATIONS = [
  { value: "1", labelKey: "sadu.idleOneMinute" },
  { value: "2", labelKey: "sadu.idleTwoMinutes" },
  { value: "5", labelKey: "sadu.idleFiveMinutes" },
  { value: "10", labelKey: "sadu.idleTenMinutes" },
] as const;
export const IdleSettings = ({ settings, actions }: SettingsSectionProps) => {
  const { t, language } = useTranslation();
  const environment = useSettingsEnvironment();
  const sleep = settings.saduSleep && settings.saduSleep.at > Date.now() ? settings.saduSleep : null;
  const sleepOptions = [
    { value: "0", labelKey: "sadu.sleepOff" as const },
    ...SADU_SLEEP_MINUTES.map((minutes) => ({ value: String(minutes), labelKey: `sadu.sleep${minutes}` as const })),
  ];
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
      {/* Idle over HDMI and the sleep timer run in the Samsung watcher. */}
      {tvSystem().samsungFeatures && (
        <>
          <SettingsField title={t("sadu.idleOverHdmi")} description={t("sadu.idleOverHdmiHint")}>
            <SettingsToggle
              focusKey="sadu-idle-hdmi"
              label={t("sadu.idleOverHdmi")}
              checked={settings.saduIdleOverHdmi}
              onChange={(saduIdleOverHdmi) => environment.settings.update({ saduIdleOverHdmi })}
            />
          </SettingsField>
          <SettingsField
            title={t("sadu.sleepTimer")}
            description={
              sleep
                ? t("sadu.sleepAt", {
                    time: new Date(sleep.at).toLocaleTimeString(language, { hour: "numeric", minute: "2-digit" }),
                  })
                : t("sadu.sleepTimerHint")
            }
            topAligned
          >
            <ChoiceGroup
              id="sadu-sleep-timer"
              label={t("sadu.sleepTimer")}
              value={sleep ? String(sleep.minutes) : "0"}
              options={sleepOptions}
              onSelect={(value) => {
                const minutes = Number(value);
                environment.settings.update({
                  saduSleep: minutes ? { at: Date.now() + minutes * 60000, minutes } : null,
                });
              }}
            />
          </SettingsField>
        </>
      )}
    </>
  );
};
