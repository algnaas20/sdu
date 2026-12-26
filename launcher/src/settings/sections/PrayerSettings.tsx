import { AudioLines, CloudSun, Moon, Sunset } from "lucide-preact";
import { useEffect, useState } from "preact/hooks";

import type { InstalledApp } from "../../contracts/launcher";
import { tryCall } from "../../home/components/PrayerCall/PrayerCall";
import { useTranslation } from "../../shared/i18n/useTranslation";
import { adhanName } from "../../shared/prayer/adhanName";
import { keepAdhans } from "../../shared/prayer/adhanShelf";
import { type Adhan, ADHANS, adhanSound } from "../../shared/prayer/prayerCall";
import { tvSystem } from "../../shared/tvSystem";
import { AlertsField } from "../components/AlertsField/AlertsField";
import { ChoiceGroup } from "../components/ChoiceGroup";
import { ChoiceOption } from "../components/ChoiceOption/ChoiceOption";
import { ControlGroup } from "../components/ControlGroup/ControlGroup";
import { SettingsField } from "../components/SettingsField/SettingsField";
import { SettingsGroup } from "../components/SettingsGroup/SettingsGroup";
import { SettingsToggle } from "../components/SettingsToggle/SettingsToggle";
import { useSettingsEnvironment } from "../hooks/useSettingsEnvironment";
import type { SettingsSectionProps, SettingsServices } from "../types";

import { SaduCityField } from "./home/SaduCityField";
import { IdlePermission } from "./IdlePermission";
import styles from "./PrayerSettings.module.css";

const HIJRI_SHIFTS = [
  { value: "-1", labelKey: "sadu.hijriMinus" },
  { value: "0", labelKey: "sadu.hijriSame" },
  { value: "1", labelKey: "sadu.hijriPlus" },
] as const;

/** Whether the chosen recording lies on this TV already; it is fetched as soon as it is chosen. */
const useKept = (adhan: Adhan, wanted: boolean) => {
  const [kept, setKept] = useState<boolean>();
  useEffect(() => {
    const usual = adhanSound(adhan, false);
    const fajr = adhanSound(adhan, true);
    if (!wanted || !usual || !fajr) {
      return;
    }
    let here = true;
    setKept(undefined);
    void keepAdhans([usual.url, fajr.url]).then((done) => here && setKept(done));
    return () => {
      here = false;
    };
  }, [adhan, wanted]);
  return kept;
};

/** Everything about the prayers and the weather: the city both follow, the notice and the adhan, the Hijri date. */
export const PrayerSettings = ({
  settings,
  actions,
  active,
  apps,
  describeApp,
}: SettingsSectionProps & {
  active: boolean;
  apps: readonly InstalledApp[];
  describeApp: SettingsServices["describeApp"];
}) => {
  const { t } = useTranslation();
  const change = useSettingsEnvironment().settings.update;
  const on = settings.saduPrayerAlerts !== "off";
  const sounds = settings.saduAdhan !== "none";
  const kept = useKept(settings.saduAdhan, active && on);
  const homeOnly = tvSystem().prayers?.everywhere() === false && !tvSystem().samsungFeatures;
  const status = () => {
    if (kept === undefined) {
      return t("prayer.fetching");
    }
    return t(kept ? "prayer.kept" : "prayer.missing");
  };
  return (
    <>
      <SettingsGroup>
        <SaduCityField settings={settings} actions={actions} active={active} />
      </SettingsGroup>
      <AlertsField
        id="prayer-alerts"
        title={t("prayer.alerts")}
        description={t(homeOnly ? "prayer.alertsHomeOnly" : "prayer.alertsHint")}
        value={settings.saduPrayerAlerts}
        quiet={settings.saduPrayerExcept}
        apps={apps}
        active={active}
        describeApp={describeApp}
        onSelect={(saduPrayerAlerts) => change({ saduPrayerAlerts })}
        onQuiet={(saduPrayerExcept) => change({ saduPrayerExcept })}
      >
        {on && (
          <SettingsField
            title={t("prayer.adhan")}
            description={t("prayer.adhanHint")}
            icon={AudioLines}
            on={sounds}
            status={sounds ? status() : undefined}
            details={
              <div class={styles.voices}>
                <ControlGroup
                  id="prayer-adhan"
                  label={t("prayer.adhan")}
                  columns={ADHANS.length}
                  chosen={ADHANS.indexOf(settings.saduAdhan)}
                >
                  {ADHANS.map((adhan) => {
                    const sound = adhanSound(adhan, false);
                    const name = sound && adhanName(sound, t);
                    return (
                      <ChoiceOption
                        key={adhan}
                        id={"prayer-adhan:" + adhan}
                        selected={settings.saduAdhan === adhan}
                        onSelect={() => change({ saduAdhan: adhan })}
                      >
                        {name ? (
                          <span class={styles.voice}>
                            <strong>{name.muezzin}</strong>
                            <small>{name.mosque}</small>
                          </span>
                        ) : (
                          t("prayer.adhanNone")
                        )}
                      </ChoiceOption>
                    );
                  })}
                </ControlGroup>
              </div>
            }
          >
            <ControlGroup id="prayer-try-actions">
              <ChoiceOption id="prayer:try" inline onSelect={() => tryCall(false)}>
                {t("prayer.try")}
              </ChoiceOption>
              {sounds && (
                <ChoiceOption id="prayer:try-fajr" inline onSelect={() => tryCall(true)}>
                  {t("prayer.tryFajr")}
                </ChoiceOption>
              )}
            </ControlGroup>
          </SettingsField>
        )}
      </AlertsField>
      {on && homeOnly && <IdlePermission titleKey="sadu.keysAllow" />}
      <SettingsGroup>
        <SettingsField title={t("sadu.hijriShift")} description={t("sadu.hijriShiftHint")} icon={Moon}>
          <ChoiceGroup
            id="sadu-hijri-shift"
            label={t("sadu.hijriShift")}
            value={String(settings.saduHijriShift)}
            options={HIJRI_SHIFTS}
            onSelect={(days) => change({ saduHijriShift: Number(days) })}
          />
        </SettingsField>
      </SettingsGroup>
      <SettingsGroup pairs>
        <SettingsField title={t("sadu.homePrayer")} icon={Sunset} on={settings.saduShowPrayer}>
          <SettingsToggle
            focusKey="home-prayer"
            label={t("sadu.homePrayer")}
            checked={settings.saduShowPrayer}
            onChange={actions.setSaduShowPrayer}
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
      </SettingsGroup>
    </>
  );
};
