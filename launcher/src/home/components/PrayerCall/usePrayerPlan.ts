import { useEffect, useMemo } from "preact/hooks";

import type { SettingsSnapshot } from "../../../contracts/preferences";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import { adhanName } from "../../../shared/prayer/adhanName";
import { keepAdhans } from "../../../shared/prayer/adhanShelf";
import { type PrayerPlan, prayerPlan } from "../../../shared/prayer/prayerCall";
import { tvSystem } from "../../../shared/tvSystem";
import { formatTime, getPrayers } from "../SaduDashboard/dashboardData";

const DAY_MS = 86_400_000;
const FETCH_AFTER_MS = 4000;

/** When this TV calls to prayer in the days to come, handed to the TV as well where it calls by itself. */
export const usePrayerPlan = (preferences: SettingsSnapshot, now: number): PrayerPlan => {
  const { language, t } = useTranslation();
  const { saduAdhan: adhan, saduCity, saduPrayerAlerts: alerts, saduPrayerExcept: except, timeFormat } = preferences;
  const day = Math.floor(now / DAY_MS);
  const plan = useMemo(
    () =>
      prayerPlan(Date.now(), {
        adhan,
        alerts,
        except,
        formatTime,
        nameOf: (sound) => {
          const { mosque, muezzin } = adhanName(sound, t);
          return muezzin + " · " + mosque;
        },
        prayersOf: getPrayers,
        words: { title: t("prayer.now"), stop: t(adhan === "none" ? "prayer.hide" : "prayer.stop") },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the times follow the city, the language and the clock's hours
    [adhan, alerts, day, except, language, saduCity, timeFormat],
  );
  useEffect(() => tvSystem().prayers?.configure(plan), [plan]);
  const usual = plan.usual?.url;
  const fajr = plan.fajr?.url;
  useEffect(() => {
    if (alerts === "off" || !usual || !fajr || tvSystem().prayers?.everywhere()) {
      return;
    }
    // Home comes first; the recording has time until the next prayer.
    const timer = window.setTimeout(() => void keepAdhans([usual, fajr]), FETCH_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [alerts, fajr, usual]);
  return plan;
};
