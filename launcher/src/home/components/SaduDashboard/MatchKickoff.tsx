import { formatShortDate, formatTime, formatWeekday } from "./dashboardData";
import { SecondCountdown } from "./SecondCountdown";

const DAY_MS = 24 * 3600 * 1000;

export const MatchKickoff = ({
  date,
  now,
  active,
  layout = "inline",
}: {
  active: boolean;
  date: string;
  layout?: "inline" | "stacked";
  now: number;
}) => {
  const target = Date.parse(date);
  if (!Number.isFinite(target)) {
    return <span>—</span>;
  }
  const remaining = target - now;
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
