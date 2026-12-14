import { useRef } from "preact/hooks";

import { useTranslation } from "../../../shared/i18n/useTranslation";

import { formatTime, getPrayers, nextPrayer, previousPrayer } from "./dashboardData";
import { stateOf } from "./PrayerDetails";
import styles from "./SaduDashboard.module.css";
import { remainingText, useSecondTime } from "./useSecondTime";

export const PrayerSummary = ({ active }: { active: boolean }) => {
  const { t, language } = useTranslation();
  const now = useSecondTime(active);
  const cached = useRef<{
    day: ReturnType<typeof getPrayers>;
    next: ReturnType<typeof nextPrayer>;
    previous: ReturnType<typeof previousPrayer>;
    sampled: number;
    language: string;
  }>();
  if (
    !cached.current ||
    !cached.current.next ||
    cached.current.language !== language ||
    now >= cached.current.next.at ||
    now < cached.current.sampled ||
    now - cached.current.sampled > 2000
  ) {
    const next = nextPrayer(now);
    cached.current = {
      sampled: now,
      language,
      next,
      previous: previousPrayer(now),
      // The steps follow the day of the next prayer (tomorrow after Isha), as in the details sheet.
      day: getPrayers(next ? next.at : now).filter((entry) => entry.prayer),
    };
  }
  cached.current.sampled = now;
  const { next, previous, day } = cached.current;
  const span = next && previous ? next.at - previous.at : 0;
  const progress = span > 0 && previous ? Math.min(1, Math.max(0, (now - previous.at) / span)) : 0;
  return (
    <>
      <span class={styles.label}>{t("sadu.nextPrayer")}</span>
      <span class={styles.summary}>{next ? next.name + " · " + formatTime(next.at) : "—"}</span>
      {next && (
        <strong class={styles.countdown} data-prayer-countdown dir="ltr">
          {remainingText(next.at, now)}
        </strong>
      )}
      <span class={styles.prayerTrack} aria-hidden="true">
        <i style={{ transform: "scaleX(" + progress + ")" }} />
      </span>
      <span class={styles.prayerSteps} aria-hidden="true">
        {day.map((entry) => (
          <span key={entry.name} data-state={stateOf(entry.at, now, next?.at)}>
            {entry.name}
          </span>
        ))}
      </span>
    </>
  );
};
