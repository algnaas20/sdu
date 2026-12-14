import { useRef } from "preact/hooks";

import {
  formatFullDate,
  formatHijri,
  formatTime,
  formatTimeParts,
  type Match,
  matchName,
  matchState,
  nextPrayer,
  upcomingMatches,
  type Weather,
} from "./dashboardData";
import { MatchKickoff } from "./MatchKickoff";
import { teamName } from "./names";
import styles from "./SaduDashboard.module.css";
import { saduLanguage } from "./saduLanguage";
import { useIdleDrift } from "./useIdleDrift";
import { describeWeather, WeatherIcon } from "./WeatherIcon";

export const SaduIdleCard = ({
  now,
  showTime = true,
  showDate = true,
  weather,
  hilal,
  teamLabel = teamName("Al Hilal"),
  onWake,
}: {
  now: number;
  hilal?: Match[];
  /** Arabic name of the owner's first team, shown while its fixtures are missing. */
  teamLabel?: string;
  onWake?(): void;
  showTime?: boolean;
  showDate?: boolean;
  weather?: Weather["current"];
}) => {
  const card = useRef<HTMLDivElement>(null);
  useIdleDrift(card);
  const next = nextPrayer(now);
  const clockParts = formatTimeParts(now);
  const period = clockParts.find((part) => part.type === "dayPeriod")?.value;
  const clock = clockParts.length
    ? clockParts
        .filter((part) => part.type !== "dayPeriod")
        .map((part) => part.value)
        .join("")
        .trim()
    : formatTime(now);
  const match = upcomingMatches(hilal, now).find(
    (event) => matchState(event)?.type?.state !== "in" && Date.parse(event.date) > now,
  );
  return (
    <div class={styles.idle} data-sadu-idle onPointerDown={onWake}>
      <div ref={card} class={styles.idleCard} data-sadu-idle-card dir={saduLanguage() === "ar" ? "rtl" : "ltr"}>
        <div class={styles.idleHeader}>
          {showTime && (
            <strong class={styles.idleClock}>
              <bdi>{clock}</bdi>
              {period && <small>{period}</small>}
            </strong>
          )}
          {showDate && (
            <div class={styles.idleDates}>
              <span>{formatHijri(now)}</span>
              <span>{formatFullDate(now)}</span>
            </div>
          )}
        </div>
        <div class={styles.idleStatus}>
          <div class={styles.idlePrayer}>
            <span class={styles.idleCaption}>{next?.name ?? "—"}</span>
            <span class={styles.idleValue}>
              <bdi>{next ? formatTime(next.at) : "—"}</bdi>
            </span>
          </div>
          <div class={styles.idleWeather}>
            <WeatherIcon code={weather?.weather_code} day={weather?.is_day !== 0} />
            <div>
              <span class={styles.idleValue}>
                <bdi dir="ltr">
                  {weather && Number.isFinite(weather.temperature_2m) ? Math.round(weather.temperature_2m) + "°" : "—"}
                </bdi>
              </span>
              <span class={styles.idleCaption}>{weather ? describeWeather(weather.weather_code) : "—"}</span>
            </div>
          </div>
        </div>
        <div class={styles.idleMatch}>
          {match ? (
            <>
              <span class={styles.idleFixture}>{matchName(match)}</span>
              <small>
                <MatchKickoff date={match.date} now={now} active layout="stacked" />
              </small>
            </>
          ) : (
            <span class={styles.idleFixture}>{teamLabel} · —</span>
          )}
        </div>
      </div>
    </div>
  );
};
