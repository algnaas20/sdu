import { useRef } from "preact/hooks";

import { useTranslation } from "../../../shared/i18n/useTranslation";
import { GlassSurface } from "../../../shared/turaif/GlassSurface/GlassSurface";

import { clockEdition, fastingNow, formatTime, getPrayers, nextPrayer, previousPrayer } from "./dashboardData";
import { hijriEdition } from "./hijri";
import { stateOf } from "./PrayerDetails";
import styles from "./SaduDashboard.module.css";
import { remainingText, useSecondTime } from "./useSecondTime";

/** `tall`: the card is as high as the column beside it, and lists the times of the whole day. */
export const PrayerSummary = ({ active, tall = false }: { active: boolean; tall?: boolean }) => {
  const { t, language } = useTranslation();
  const now = useSecondTime(active);
  const cached = useRef<{
    day: ReturnType<typeof getPrayers>;
    edition: number;
    fasting: ReturnType<typeof fastingNow>;
    next: ReturnType<typeof nextPrayer>;
    previous: ReturnType<typeof previousPrayer>;
    sampled: number;
    language: string;
    clock: object;
  }>();
  if (
    !cached.current ||
    !cached.current.next ||
    cached.current.language !== language ||
    // Another city, chosen while the card is on screen.
    cached.current.clock !== clockEdition() ||
    // Ramadan may be announced while the card is on screen.
    cached.current.edition !== hijriEdition() ||
    now >= cached.current.next.at ||
    now < cached.current.sampled ||
    now - cached.current.sampled > 2000
  ) {
    const next = nextPrayer(now);
    cached.current = {
      sampled: now,
      language,
      clock: clockEdition(),
      edition: hijriEdition(),
      next,
      previous: previousPrayer(now),
      fasting: fastingNow(now),
      // The steps follow the day of the next prayer (tomorrow after Isha), as in the details sheet.
      day: getPrayers(next ? next.at : now),
    };
  }
  cached.current.sampled = now;
  const { next, previous, day, fasting } = cached.current;
  // Iftar is Maghrib and imsak is Fajr: once that prayer is the next one, its own countdown says it.
  const waiting = fasting?.at === next?.at;
  const span = next && previous ? next.at - previous.at : 0;
  const progress = span > 0 && previous ? Math.min(1, Math.max(0, (now - previous.at) / span)) : 0;
  // Half-percent steps: the figures light up a few times an hour, not with every second of the countdown.
  const woven = Math.round(progress * 200) / 2;
  return (
    <>
      <GlassSurface />
      <span class={styles.nextPrayer}>
        <b>
          {next ? next.name : "—"}
          {fasting && waiting && (
            <small data-fasting={fasting.kind}>{t(fasting.kind === "iftar" ? "sadu.iftar" : "sadu.imsak")}</small>
          )}
        </b>
        <span>{next ? formatTime(next.at) : ""}</span>
      </span>
      {next && (
        <strong class={styles.countdown} data-prayer-countdown dir="ltr">
          {remainingText(next.at, now)}
        </strong>
      )}
      <span class={styles.weave} data-prayer-weave aria-hidden="true">
        <i style={{ "--weave-left": 100 - woven + "%" }} />
      </span>
      {fasting && !waiting && (
        <span class={styles.fasting} data-fasting={fasting.kind}>
          <span>{t(fasting.kind === "iftar" ? "sadu.toIftar" : "sadu.toImsak")}</span>
          <bdi dir="ltr">{remainingText(fasting.at, now).slice(0, 5)}</bdi>
        </span>
      )}
      {tall ? (
        <span class={styles.prayerTimes}>
          {day.map((entry) => (
            <span
              key={entry.name}
              data-state={stateOf(entry.at, now, next?.at)}
              data-sunrise={entry.prayer ? undefined : "true"}
            >
              <span>{entry.name}</span>
              <bdi>{formatTime(entry.at)}</bdi>
            </span>
          ))}
        </span>
      ) : (
        <span class={styles.prayerSteps} aria-hidden="true">
          {day
            .filter((entry) => entry.prayer)
            .map((entry) => (
              <span key={entry.name} data-state={stateOf(entry.at, now, next?.at)}>
                {entry.name}
              </span>
            ))}
        </span>
      )}
    </>
  );
};
