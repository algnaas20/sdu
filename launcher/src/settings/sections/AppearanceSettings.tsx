import { CalendarDays, Clock, Clock12, Droplets, MoonStar, Music2 } from "lucide-preact";

import { useTranslation } from "../../shared/i18n/useTranslation";
import { SOUND_KEY } from "../../shared/navigationSound/createNavigationSound";
import { GLASS_CLARITY } from "../../shared/turaif/turaifPainter";
import { ChoiceGroup } from "../components/ChoiceGroup";
import { SettingsField } from "../components/SettingsField/SettingsField";
import { SettingsGroup } from "../components/SettingsGroup/SettingsGroup";
import { SettingsToggle } from "../components/SettingsToggle/SettingsToggle";
import { useSettingsEnvironment } from "../hooks/useSettingsEnvironment";
import type { SettingsSectionProps } from "../types";

const HOURS = [
  { value: "12", labelKey: "sadu.clock12" },
  { value: "24", labelKey: "sadu.clock24" },
] as const;

/** Each is heard as soon as the remote stands on it (shared/navigationSound). */
const SOUNDS = [
  { value: "pearl", labelKey: "sadu.soundPearl" },
  { value: "harp", labelKey: "sadu.soundHarp" },
  { value: "crystal", labelKey: "sadu.soundCrystal" },
  { value: "star", labelKey: "sadu.soundStar" },
  { value: "off", labelKey: "sadu.soundOff" },
] as const;

/** Numbers alone: the same in every language. */
const GLASS_CHOICES = GLASS_CLARITY.map((percent) => ({ value: String(percent), label: percent + "%" }));

export const AppearanceSettings = ({ settings, actions }: SettingsSectionProps) => {
  const { t } = useTranslation();
  const environment = useSettingsEnvironment();
  const change = environment.settings.update;
  return (
    <>
      <SettingsGroup>
        <SettingsField title={t("sadu.glassClarity")} description={t("sadu.glassClarityHint")} icon={Droplets}>
          <ChoiceGroup
            id="sadu-glass-clarity"
            label={t("sadu.glassClarity")}
            value={String(settings.saduGlassClarity)}
            options={GLASS_CHOICES}
            onSelect={(percent) => change({ saduGlassClarity: Number(percent) })}
          />
        </SettingsField>
        <SettingsField
          title={t("night.calm")}
          description={t("night.calmHint")}
          icon={MoonStar}
          on={settings.saduNightCalm}
        >
          <SettingsToggle
            focusKey="night-calm"
            label={t("night.calm")}
            checked={settings.saduNightCalm}
            onChange={(saduNightCalm) => change({ saduNightCalm })}
          />
        </SettingsField>
        <SettingsField title={t("sadu.sound")} description={t("sadu.soundHint")} icon={Music2}>
          <ChoiceGroup
            id={SOUND_KEY}
            label={t("sadu.sound")}
            value={settings.saduSound ?? "off"}
            options={SOUNDS}
            onSelect={(saduSound) => change({ saduSound })}
          />
        </SettingsField>
      </SettingsGroup>
      <SettingsGroup>
        <SettingsField title={t("sadu.homeTime")} icon={Clock} on={settings.showTime}>
          <SettingsToggle
            focusKey="home-time"
            label={t("sadu.homeTime")}
            checked={settings.showTime}
            onChange={actions.setTimeVisible}
          />
        </SettingsField>
        <SettingsField title={t("sadu.homeDates")} icon={CalendarDays} on={settings.showDate}>
          <SettingsToggle
            focusKey="home-dates"
            label={t("sadu.homeDates")}
            checked={settings.showDate}
            onChange={actions.setDateVisible}
          />
        </SettingsField>
        <SettingsField title={t("sadu.clockHours")} icon={Clock12} hidden={!settings.showTime}>
          <ChoiceGroup
            id="sadu-clock-hours"
            label={t("sadu.clockHours")}
            value={settings.timeFormat}
            options={HOURS}
            onSelect={(format) => actions.setTimeFormat(format)}
          />
        </SettingsField>
      </SettingsGroup>
    </>
  );
};
