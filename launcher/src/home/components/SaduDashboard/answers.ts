import type { Match, Weather } from "./dashboardData";

// What a service sends is looked at before it is shown or kept: one odd answer kept in storage once left Home empty at
// every start until it was forgotten.

const filled = (value: unknown) => Array.isArray(value) && value.length > 0;

export const isWeather = (value: unknown): value is Weather => {
  const weather = value as Partial<Weather> | null | undefined;
  return (
    !!weather &&
    typeof weather.current?.temperature_2m === "number" &&
    filled(weather.hourly?.time) &&
    filled(weather.hourly?.temperature_2m) &&
    (!weather.daily || (filled(weather.daily.temperature_2m_max) && filled(weather.daily.temperature_2m_min)))
  );
};

export const isMatch = (value: unknown): value is Match => {
  const match = value as Partial<Match> | null | undefined;
  const teams: unknown = match?.competitions?.[0]?.competitors;
  return (
    !!match &&
    typeof match.id === "string" &&
    Number.isFinite(Date.parse(match.date ?? "")) &&
    Array.isArray(teams) &&
    teams.length > 0 &&
    (teams as readonly ({ team?: { displayName?: unknown } } | null)[]).every(
      (entry) => typeof entry?.team?.displayName === "string",
    )
  );
};
