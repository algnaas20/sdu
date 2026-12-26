import { CalendarDays, Clock, Clock12, CloudSun, Droplets, Moon, Music2, Sunset, Trophy, Users } from "lucide-preact";

import { useTranslation } from "../../shared/i18n/useTranslation";
import { SOUND_KEY } from "../../shared/navigationSound/createNavigationSound";
import { GLASS_CLARITY } from "../../shared/turaif/turaifPainter";
import { ChoiceGroup } from "../components/ChoiceGroup";
import { SettingsField } from "../components/SettingsField/SettingsField";
import { SettingsGroup } from "../components/SettingsGroup/SettingsGroup";
import { SettingsToggle } from "../components/SettingsToggle/SettingsToggle";
import { useSettingsEnvironment } from "../hooks/useSettingsEnvironment";
import type { SettingsSectionProps } from "../types";

import { SaduCityField } from "./home/SaduCityField";
import { SaduTeamField } from "./home/SaduTeamField";

const HOURS = [
  { value: "12", labelKey: "sadu.clock12" },
  { value: "24", labelKey: "sadu.clock24" },
] as const;

const HIJRI_SHIFTS = [
  { value: "-1", labelKey: "sadu.hijriMinus" },
  { value: "0", labelKey: "sadu.hijriSame" },
  { value: "1", labelKey: "sadu.hijriPlus" },
] as const;

const TEAM_COUNTS = [
  { value: "1", labelKey: "sadu.teamsOne" },
  { value: "2", labelKey: "sadu.teamsTwo" },
  { value: "3", labelKey: "sadu.teamsThree" },
  { value: "4", labelKey: "sadu.teamsFour" },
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

export const AppearanceSettings = ({ settings, actions, active }: SettingsSectionProps & { active: boolean }) => {
  const { t } = useTranslation();
  const environment = useSettingsEnvironment();
  const change = environment.settings.update;
  return (
    <>
      <SettingsGroup pairs>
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
        <SettingsField title={t("sadu.homeWeather")} icon={CloudSun} on={settings.showWeather}>
          <SettingsToggle
            focusKey="home-weather"
            label={t("sadu.homeWeather")}
            checked={settings.showWeather}
            onChange={actions.setWeatherVisible}
          />
        </SettingsField>
        <SettingsField title={t("sadu.homePrayer")} icon={Sunset} on={settings.saduShowPrayer}>
          <SettingsToggle
            focusKey="home-prayer"
            label={t("sadu.homePrayer")}
            checked={settings.saduShowPrayer}
            onChange={actions.setSaduShowPrayer}
          />
        </SettingsField>
      </SettingsGroup>
      <SettingsGroup>
        <SettingsField title={t("sadu.clockHours")} icon={Clock12} hidden={!settings.showTime}>
          <ChoiceGroup
            id="sadu-clock-hours"
            label={t("sadu.clockHours")}
            value={settings.timeFormat}
            options={HOURS}
            onSelect={(format) => actions.setTimeFormat(format)}
          />
        </SettingsField>
        <SettingsField title={t("sadu.hijriShift")} description={t("sadu.hijriShiftHint")} icon={Moon}>
          <ChoiceGroup
            id="sadu-hijri-shift"
            label={t("sadu.hijriShift")}
            value={String(settings.saduHijriShift)}
            options={HIJRI_SHIFTS}
            onSelect={(days) => change({ saduHijriShift: Number(days) })}
          />
        </SettingsField>
        <SettingsField title={t("sadu.glassClarity")} description={t("sadu.glassClarityHint")} icon={Droplets}>
          <ChoiceGroup
            id="sadu-glass-clarity"
            label={t("sadu.glassClarity")}
            value={String(settings.saduGlassClarity)}
            options={GLASS_CHOICES}
            onSelect={(percent) => change({ saduGlassClarity: Number(percent) })}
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
        <SaduCityField settings={settings} actions={actions} active={active} />
      </SettingsGroup>
      <SettingsGroup>
        <SettingsField title={t("sadu.homeMatches")} icon={Trophy} on={settings.saduShowMatches}>
          <SettingsToggle
            focusKey="home-matches"
            label={t("sadu.homeMatches")}
            checked={settings.saduShowMatches}
            onChange={actions.setSaduShowMatches}
          />
        </SettingsField>
        <SettingsField
          title={t("sadu.teamCount")}
          description={t("sadu.teamCountHint")}
          icon={Users}
          hidden={!settings.saduShowMatches}
        >
          <ChoiceGroup
            id="sadu-team-count"
            label={t("sadu.teamCount")}
            value={String(settings.saduTeams.length)}
            options={TEAM_COUNTS}
            onSelect={(count) => actions.setSaduTeamCount(Number(count))}
          />
        </SettingsField>
        {settings.saduTeams.map((_, slot) => (
          <SaduTeamField key={slot} slot={slot} settings={settings} actions={actions} active={active} />
        ))}
      </SettingsGroup>
    </>
  );
};
