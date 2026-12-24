import { memo } from "preact/compat";

import { useStore, useStoreSelector } from "../../../shared/hooks/useStore";
import { useTranslation } from "../../../shared/i18n/useTranslation";
import type { HomeEnvironment } from "../../types";
import {
  formatDate,
  formatHijri,
  formatTime,
  formatTimeParts,
  setClockHours,
  setHijriShift,
  setSaduCity,
  setSaduLanguage,
} from "../SaduDashboard/dashboardData";

import styles from "./HomeHeader.module.css";

/**
 * The Sadu clock sits in the header's top-left corner, above the prayer card. It stays lit like the gear:
 * the idle screen and the details sheet already cover the header, so it needs no hidden state or layer.
 */
export const SaduClock = memo(({ env }: { env: HomeEnvironment }) => {
  const { language } = useTranslation();
  const now = useStore(env.status.time);
  const showTime = useStoreSelector(env.settings, (settings) => settings.showTime);
  const showDate = useStoreSelector(env.settings, (settings) => settings.showDate);
  const timeFormat = useStoreSelector(env.settings, (settings) => settings.timeFormat);
  const city = useStoreSelector(env.settings, (settings) => settings.saduCity);
  const hijriShift = useStoreSelector(env.settings, (settings) => settings.saduHijriShift);
  // The header renders before the dashboard: set the shared formats first (each is a no-op when unchanged).
  setSaduLanguage(language === "ar" ? "ar" : "en");
  setClockHours(timeFormat);
  setSaduCity(city);
  setHijriShift(hijriShift);
  const parts = formatTimeParts(now);
  const period = parts.find((part) => part.type === "dayPeriod")?.value;
  const time = parts.length
    ? parts
        .filter((part) => part.type !== "dayPeriod")
        .map((part) => part.value)
        .join("")
        .trim()
    : formatTime(now);
  if (!showTime && !showDate) {
    return null;
  }
  return (
    <div class={styles.saduClock} data-sadu-clock>
      {showTime && (
        <strong>
          {time}
          {period && <small>{period}</small>}
        </strong>
      )}
      {showDate && (
        <div class={styles.saduDates} dir={language === "ar" ? "rtl" : "ltr"}>
          <span>{formatDate(now)}</span>
          <span>{formatHijri(now)}</span>
        </div>
      )}
    </div>
  );
});
