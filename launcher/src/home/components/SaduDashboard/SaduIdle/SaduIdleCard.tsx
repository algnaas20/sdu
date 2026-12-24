import { useLayoutEffect, useRef } from "preact/hooks";

import { glassLight } from "../../../../shared/turaif/glassLight";
import {
  calledOff,
  fastingNow,
  formatFullDate,
  formatHijri,
  formatTime,
  formatTimeParts,
  hijriDay,
  type Match,
  matchState,
  nextPrayer,
  previousPrayer,
  upcomingMatches,
  type Weather,
} from "../dashboardData";
import { byLanguage, IDLE_WORDS, saduLanguage } from "../saduLanguage";
import { describeWeather, WeatherIcon } from "../WeatherIcon";

import { IdleFixture } from "./IdleFixture";
import { IdleMoon } from "./IdleMoon";
import styles from "./SaduIdleCard.module.css";
import { useIdleDrift } from "./useIdleDrift";

/** Whole motifs across the card: 553 px of a 23.7 px motif. */
const WEAVE = 23;

/** Hours and minutes left. The idle screen counts no seconds: every change of a digit is a picture to draw. */
const left = (ms: number) => {
  const minutes = Math.max(0, Math.ceil(ms / 60000));
  return Math.floor(minutes / 60) + ":" + String(minutes % 60).padStart(2, "0");
};

/**
 * The idle screen: one small, very dim piece of brown glass on black, always moving; small enough that no part of the
 * panel lies under it wherever it goes. It says the time, the date with tonight's
 * moon, the way to the next prayer, the weather, and the game that is on or has just ended.
 */
export const SaduIdleCard = ({
  now,
  showTime = true,
  showDate = true,
  weather,
  matches,
  onWake,
}: {
  matches?: readonly Match[];
  now: number;
  onWake?(): void;
  showDate?: boolean;
  showTime?: boolean;
  weather?: Weather["current"];
}) => {
  const card = useRef<HTMLDivElement>(null);
  const light = useRef<HTMLCanvasElement>(null);
  useIdleDrift(card);
  useLayoutEffect(() => {
    const canvas = light.current;
    const host = card.current;
    if (!canvas || !host || !host.offsetWidth) {
      return;
    }
    const shape = { width: host.offsetWidth, height: host.offsetHeight, radius: 36 };
    canvas.width = shape.width;
    canvas.height = shape.height;
    canvas.getContext("2d")?.putImageData(new ImageData(glassLight(shape), shape.width, shape.height), 0, 0);
  }, [matches?.length, showTime, showDate]);
  const next = nextPrayer(now);
  const previous = previousPrayer(now);
  const span = next && previous ? next.at - previous.at : 0;
  const woven = span > 0 && previous ? Math.round(Math.min(1, (now - previous.at) / span) * WEAVE) / WEAVE : 0;
  const fasting = fastingNow(now);
  const fastingWord = IDLE_WORDS[fasting?.kind === "iftar" ? "toIftar" : "toImsak"][saduLanguage()];
  const parts = formatTimeParts(now);
  const period = parts.find((part) => part.type === "dayPeriod")?.value;
  const clock = parts.length
    ? parts
        .filter((part) => part.type !== "dayPeriod")
        .map((part) => part.value)
        .join("")
        .trim()
    : formatTime(now);
  const games = upcomingMatches(matches ? [...matches] : undefined, now);
  const match =
    games.find((game) => matchState(game)?.type?.state === "in" && !calledOff(game)) ??
    games.find((game) => matchState(game)?.type?.state === "post" && !calledOff(game)) ??
    games[0];
  return (
    <div class={styles.idle} data-sadu-idle onPointerDown={onWake}>
      <div ref={card} class={styles.card} data-sadu-idle-card dir={byLanguage("rtl", "ltr")}>
        <canvas ref={light} class={styles.light} aria-hidden="true" />
        <div class={styles.top}>
          {showTime && (
            <strong class={styles.clock}>
              <bdi>{clock}</bdi>
              {period && <small>{period}</small>}
            </strong>
          )}
          {showDate && (
            <div class={styles.dates}>
              <span>{formatHijri(now)}</span>
              <span>{formatFullDate(now)}</span>
            </div>
          )}
          <IdleMoon day={hijriDay(now)} />
        </div>
        <span class={styles.weave} aria-hidden="true">
          <i style={{ "--weave-left": (1 - woven) * 100 + "%" }} />
        </span>
        <div class={styles.row}>
          <span class={styles.prayer}>
            <b>{next?.name ?? "—"}</b>
            {fasting && fasting.at === next?.at && <small>{fastingWord}</small>}
            {next && <bdi>{formatTime(next.at)}</bdi>}
            {next && <em dir="ltr">{left(next.at - now)}</em>}
          </span>
          <span class={styles.weather}>
            <WeatherIcon code={weather?.weather_code} day={weather?.is_day !== 0} />
            <bdi dir="ltr">
              {weather && Number.isFinite(weather.temperature_2m) ? Math.round(weather.temperature_2m) + "°" : "—"}
            </bdi>
            <small>{weather && describeWeather(weather.weather_code)}</small>
          </span>
        </div>
        {fasting && fasting.at !== next?.at && (
          <div class={styles.fasting} data-idle-fasting>
            <span>{fastingWord}</span>
            <bdi>{formatTime(fasting.at)}</bdi>
            <em dir="ltr">{left(fasting.at - now)}</em>
          </div>
        )}
        {match && <IdleFixture match={match} now={now} />}
      </div>
    </div>
  );
};
