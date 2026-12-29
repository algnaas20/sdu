import { Droplets, Thermometer, Wind } from "lucide-preact";

import { useTranslation } from "../../../shared/i18n/useTranslation";
import { Icon } from "../../../shared/icons/Icon/Icon";

import { formatDate, formatTime, nextHours, type Weather } from "./dashboardData";
import styles from "./SaduDashboard.module.css";
import { describeWeather, WeatherIcon } from "./WeatherIcon";

export const WeatherDetails = ({ alert, weather, now }: { alert?: string; now: number; weather: Weather }) => {
  const { t } = useTranslation();
  const { current, daily } = weather;
  const hours = nextHours(weather, now);
  const days = (daily?.time ?? [])
    .map((date, index) => ({
      at: Date.parse(date + "T12:00:00Z") - (weather.utc_offset_seconds ?? 3 * 3600) * 1000,
      high: daily?.temperature_2m_max[index],
      low: daily?.temperature_2m_min[index],
      code: daily?.weather_code?.[index],
      rain: daily?.precipitation_probability_max?.[index],
    }))
    .slice(0, 7);
  const values = hours.map((hour) => hour.temperature);
  const cold = Math.min(...values);
  const hot = Math.max(...values);
  const facts = [
    { label: t("sadu.feels"), value: current.apparent_temperature, unit: "°", icon: Thermometer },
    { label: t("sadu.humidity"), value: current.relative_humidity_2m, unit: "%", icon: Droplets },
    { label: t("sadu.wind"), value: current.wind_speed_10m, unit: t("sadu.kmh"), icon: Wind },
  ];
  return (
    <>
      <div class={styles.weatherHero}>
        <div class={styles.heroIcon}>
          <WeatherIcon code={current.weather_code} day={current.is_day !== 0} />
        </div>
        <strong dir="ltr">{Math.round(current.temperature_2m)}°</strong>
        <div>
          <p>{describeWeather(current.weather_code)}</p>
          {alert && (
            <small class={styles.weatherAlert} data-weather-alert>
              {alert}
            </small>
          )}
          {daily && (
            <small>
              {t("sadu.highs")} {Math.round(daily.temperature_2m_max[0])}° · {t("sadu.lows")}{" "}
              {Math.round(daily.temperature_2m_min[0])}°
            </small>
          )}
        </div>
      </div>
      <div class={styles.weatherFacts}>
        {facts
          .filter((fact) => fact.value !== undefined)
          .map(({ icon, label, unit, value }) => (
            <div key={label}>
              <Icon icon={icon} />
              <span>{label}</span>
              <b>
                {Math.round(value ?? 0)}
                {unit}
              </b>
            </div>
          ))}
      </div>
      <div class={styles.forecastColumns}>
        <section class={styles.hourSection + " " + styles.hourly} aria-label={t("sadu.upcomingHours")}>
          <h3>{t("sadu.upcomingHours")}</h3>
          {hours.map((hour) => {
            const localHour = hour.localHour;
            return (
              <div class={styles.forecastRow} key={hour.at}>
                <span>{formatTime(hour.at)}</span>
                <WeatherIcon code={hour.code} day={localHour >= 6 && localHour < 18} />
                <b>{Math.round(hour.temperature)}°</b>
                <div class={styles.temperatureTrack}>
                  <div style={{ width: 28 + (72 * (hour.temperature - cold)) / Math.max(1, hot - cold) + "%" }} />
                </div>
                <small>{hour.rain === undefined ? "—" : hour.rain + "%"}</small>
              </div>
            );
          })}
        </section>
        <section class={styles.hourSection} aria-label={t("sadu.weekForecast")}>
          <h3>{t("sadu.weekForecast")}</h3>
          {days.map((day) => (
            <div class={styles.weekDay} key={day.at}>
              <span>{formatDate(day.at)}</span>
              <WeatherIcon code={day.code} day />
              <b>{day.high === undefined ? "—" : Math.round(day.high) + "°"}</b>
              <b>{day.low === undefined ? "—" : Math.round(day.low) + "°"}</b>
              <small>{day.rain === undefined ? "—" : day.rain + "%"}</small>
            </div>
          ))}
        </section>
      </div>
    </>
  );
};
