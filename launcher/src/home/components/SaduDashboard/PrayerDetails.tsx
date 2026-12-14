import { useTranslation } from "../../../shared/i18n/useTranslation";

import { formatTime, getPrayers, nextPrayer, previousPrayer, saduCountry } from "./dashboardData";
import styles from "./SaduDashboard.module.css";
import { DEFAULT_METHOD, METHOD_NAMES, saduLanguage } from "./saduLanguage";
import { remainingText, useSecondTime } from "./useSecondTime";

/** "next" for the coming prayer, "passed" for earlier times today, "later" for the rest. */
export const stateOf = (at: number, now: number, nextAt: number | undefined) => {
  if (at === nextAt) {
    return "next";
  }
  return at <= now ? "passed" : "later";
};

/** The prayer card's details: the next prayer with a live countdown, then the six times of its day (tomorrow after Isha). */
export const PrayerDetails = ({ now: minute, active }: { active: boolean; now: number }) => {
  const { t } = useTranslation();
  const now = useSecondTime(active) || minute;
  const next = nextPrayer(now);
  const previous = previousPrayer(now);
  const span = next && previous ? next.at - previous.at : 0;
  const progress = span > 0 && previous ? Math.min(1, Math.max(0, (now - previous.at) / span)) : 0;
  const method = (METHOD_NAMES[(saduCountry() ?? "").toUpperCase()] ?? DEFAULT_METHOD)[saduLanguage()];
  return (
    <>
      <div class={styles.prayerHero}>
        <div>
          <span class={styles.label}>{t("sadu.nextPrayer")}</span>
          <strong>{next ? next.name : "—"}</strong>
          <small>{next ? formatTime(next.at) : ""}</small>
        </div>
        {next && (
          <b class={styles.prayerCountdown} dir="ltr" data-prayer-countdown>
            {remainingText(next.at, now)}
          </b>
        )}
        <div class={styles.prayerProgress} aria-hidden="true">
          <i style={{ transform: "scaleX(" + progress + ")" }} />
        </div>
      </div>
      <ul class={styles.prayerGrid}>
        {getPrayers(next ? next.at : now).map(({ name, at, prayer }) => (
          <li key={name} data-state={stateOf(at, now, next?.at)} data-sunrise={prayer ? undefined : "true"}>
            <span>{name}</span>
            <b>{formatTime(at)}</b>
          </li>
        ))}
      </ul>
      <p class={styles.prayerMethod}>{t("sadu.prayerMethod", { method })}</p>
    </>
  );
};
