import { CalendarDays, Cctv, Clock, CloudSun, Sunset, Trophy } from "lucide-preact";

import { useTranslation } from "../../shared/i18n/useTranslation";
import { tvSystem } from "../../shared/tvSystem";
import { SettingsField } from "../components/SettingsField/SettingsField";
import { SettingsGroup } from "../components/SettingsGroup/SettingsGroup";
import { SettingsToggle } from "../components/SettingsToggle/SettingsToggle";
import { useSettingsEnvironment } from "../hooks/useSettingsEnvironment";
import type { SettingsSectionProps } from "../types";

import { SaduCityField } from "./home/SaduCityField";

/** What stands on Home, on or off, and nothing more: the rest of a card is set inside it. */
export const HomeSettings = ({ settings, actions, active }: SettingsSectionProps & { active: boolean }) => {
  const { t } = useTranslation();
  const change = useSettingsEnvironment().settings.update;
  const cards = [
    {
      key: "home-prayer",
      title: "sadu.homePrayer",
      // The adhan is a choice of its own and goes on without the card: he is told, or he would not know where it comes from.
      hint: !settings.saduShowPrayer && settings.saduPrayerAlerts !== "off" ? "gear.prayerCalls" : "gear.inPrayer",
      icon: Sunset,
      on: settings.saduShowPrayer,
      turn: actions.setSaduShowPrayer,
    },
    { key: "home-weather", title: "sadu.homeWeather", icon: CloudSun, on: settings.showWeather, turn: actions.setWeatherVisible },
    {
      key: "home-matches",
      title: "sadu.homeMatches",
      hint: "gear.inMatches",
      icon: Trophy,
      on: settings.saduShowMatches,
      turn: actions.setSaduShowMatches,
    },
    ...(tvSystem().cameras
      ? [
          {
            key: "home-cameras",
            title: "cameras.title",
            hint: "gear.inCameras",
            icon: Cctv,
            on: settings.saduCameras,
            turn: (saduCameras: boolean) => change({ saduCameras }),
          } as const,
        ]
      : []),
    { key: "home-time", title: "sadu.homeTime", icon: Clock, on: settings.showTime, turn: actions.setTimeVisible },
    { key: "home-dates", title: "sadu.homeDates", icon: CalendarDays, on: settings.showDate, turn: actions.setDateVisible },
  ] as const;
  return (
    <>
      <SettingsGroup>
        {cards.map((card) => (
          <SettingsField
            key={card.key}
            title={t(card.title)}
            description={"hint" in card ? t(card.hint) : undefined}
            icon={card.icon}
            on={card.on}
          >
            <SettingsToggle focusKey={card.key} label={t(card.title)} checked={card.on} onChange={card.turn} />
          </SettingsField>
        ))}
      </SettingsGroup>
      <SettingsGroup>
        <SaduCityField settings={settings} actions={actions} active={active} />
      </SettingsGroup>
    </>
  );
};
