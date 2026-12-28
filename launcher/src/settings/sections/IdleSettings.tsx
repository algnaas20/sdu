import { Armchair, Cable, Hourglass, MoonStar, Timer } from "lucide-preact";

import { formatTime } from "../../home/components/SaduDashboard/dashboardData";
import { SADU_AWAY_HOURS, SADU_SLEEP_MINUTES } from "../../services/preferences/normalizeSettings";
import { useTranslation } from "../../shared/i18n/useTranslation";
import { tvSystem } from "../../shared/tvSystem";
import { ChoiceGroup } from "../components/ChoiceGroup";
import { SettingsField } from "../components/SettingsField/SettingsField";
import { SettingsGroup } from "../components/SettingsGroup/SettingsGroup";
import { SettingsToggle } from "../components/SettingsToggle/SettingsToggle";
import { useSettingsEnvironment } from "../hooks/useSettingsEnvironment";
import type { SettingsSectionProps } from "../types";

import { IdlePermission } from "./IdlePermission";

const DURATIONS = [
  { value: "1", labelKey: "sadu.idleOneMinute" },
  { value: "2", labelKey: "sadu.idleTwoMinutes" },
  { value: "5", labelKey: "sadu.idleFiveMinutes" },
  { value: "10", labelKey: "sadu.idleTenMinutes" },
] as const;

const AWAY = SADU_AWAY_HOURS.map((hours) => ({ value: String(hours), labelKey: `sadu.away${hours}` as const }));

export const IdleSettings = ({ settings, actions }: SettingsSectionProps) => {
  const { t } = useTranslation();
  const environment = useSettingsEnvironment();
  const sleep = settings.saduSleep && settings.saduSleep.at > Date.now() ? settings.saduSleep : null;
  const sleepOptions = [
    { value: "0", labelKey: "sadu.sleepOff" as const },
    ...SADU_SLEEP_MINUTES.map((minutes) => ({ value: String(minutes), labelKey: `sadu.sleep${minutes}` as const })),
  ];
  const samsung = tvSystem().samsungFeatures;
  // An ordinary app, as on LG, cannot turn the TV off.
  const ends = samsung || tvSystem().configureRemote !== undefined;
  return (
    <>
      <SettingsGroup>
        <SettingsField
          title={t("sadu.idleEnabled")}
          description={t("sadu.idleHint")}
          icon={MoonStar}
          on={settings.saduIdleEnabled}
        >
          <SettingsToggle
            focusKey="sadu-idle-enabled"
            label={t("sadu.idleEnabled")}
            checked={settings.saduIdleEnabled}
            onChange={actions.setSaduIdleEnabled}
          />
        </SettingsField>
        <SettingsField title={t("sadu.idleDelay")} icon={Hourglass}>
          <ChoiceGroup
            id="sadu-idle-duration"
            label={t("sadu.idleDelay")}
            value={String(settings.saduIdleMinutes)}
            options={DURATIONS}
            onSelect={(minutes) => actions.setSaduIdleMinutes(Number(minutes))}
          />
        </SettingsField>
        {/* Idle over HDMI and the sleep timer run in the Samsung watcher. */}
        {samsung && (
          <SettingsField
            title={t("sadu.idleOverHdmi")}
            description={t("sadu.idleOverHdmiHint")}
            icon={Cable}
            on={settings.saduIdleOverHdmi}
          >
            <SettingsToggle
              focusKey="sadu-idle-hdmi"
              label={t("sadu.idleOverHdmi")}
              checked={settings.saduIdleOverHdmi}
              onChange={(saduIdleOverHdmi) => environment.settings.update({ saduIdleOverHdmi })}
            />
          </SettingsField>
        )}
      </SettingsGroup>
      {/* Turning it off needs the same permission as long as SDU's card is still the TV's screen saver. */}
      {(settings.saduIdleEnabled || tvSystem().systemIdle?.()) && <IdlePermission />}
      <SettingsGroup hidden={!ends}>
        <SettingsField
          title={t("sadu.away")}
          description={t(samsung ? "sadu.awayHintSamsung" : "sadu.awayHint")}
          icon={Armchair}
        >
          <ChoiceGroup
            id="sadu-away-hours"
            label={t("sadu.away")}
            value={String(settings.saduAwayHours)}
            options={AWAY}
            onSelect={(hours) => environment.settings.update({ saduAwayHours: Number(hours) })}
          />
        </SettingsField>
        {samsung && (
          <SettingsField
            title={t("sadu.sleepTimer")}
            description={t("sadu.sleepTimerHint")}
            icon={Timer}
            status={sleep ? t("sadu.sleepAt", { time: formatTime(sleep.at) }) : undefined}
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
        )}
      </SettingsGroup>
    </>
  );
};
