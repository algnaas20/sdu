import { formatShortDate, formatTime, formatWeekday } from "./dashboardData";
import { startsIn } from "./saduLanguage";
import { SecondCountdown } from "./SecondCountdown";

const DAY_MS = 24 * 3600 * 1000;
const SOON_MS = 15 * 60 * 1000;

export const MatchKickoff = ({
  date,
  now,
  active,
  hour = true,
  layout = "inline",
}: {
  active: boolean;
  date: string;
  /** False while nobody has set the hour: the day alone is told. */
  hour?: boolean;
  /** "quiet" counts nothing down: the idle screen repaints only with the minute. */
  layout?: "inline" | "quiet" | "stacked";
  now: number;
}) => {
  const target = Date.parse(date);
  if (!Number.isFinite(target)) {
    return <span>—</span>;
  }
  const remaining = target - now;
  if (!hour) {
    const day = remaining > 0 && remaining < 7 * DAY_MS ? formatWeekday(target) : formatShortDate(target);
    return <time dateTime={date}>{day}</time>;
  }
  if (remaining > 0 && remaining <= SOON_MS) {
    return <b data-match-soon>{startsIn(Math.max(1, Math.ceil(remaining / 60000)))}</b>;
  }
  if (remaining > 0 && remaining <= DAY_MS && layout === "quiet") {
    return <time dateTime={date}>{formatTime(date)}</time>;
  }
  if (remaining > 0 && remaining <= DAY_MS) {
    return <SecondCountdown active={active} target={target} />;
  }
  const label = remaining > DAY_MS && remaining < 7 * DAY_MS ? formatWeekday(target) : formatShortDate(target);
  return (
    <time dateTime={date}>
      {layout === "stacked" ? (
        <>
          <span>{label}</span>
          <bdi>{formatTime(date)}</bdi>
        </>
      ) : (
        label + " · " + formatTime(date)
      )}
    </time>
  );
};
