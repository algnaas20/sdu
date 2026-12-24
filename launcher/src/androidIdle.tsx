import { render } from "preact";
import { useEffect, useState } from "preact/hooks";

import {
  bothTeams,
  setClockHours,
  setHijriShift,
  setSaduLanguage,
  useDashboardData,
} from "./home/components/SaduDashboard/dashboardData";
import { SaduIdleCard } from "./home/components/SaduDashboard/SaduIdle/SaduIdleCard";
import { launcherConfig } from "./launcherConfig";
import { DEFAULT_SETTINGS } from "./services/preferences/defaults";
import { normalizeSettings } from "./services/preferences/normalizeSettings";
import { resolveSaduLanguage } from "./shared/i18n/resolveSaduLanguage";

// Android's screen saver (SaduDream.java) opens this page over whatever is on the TV. It is the same app, so the
// owner's choices, the last matches and the last weather are already in this storage. The system takes every key.
const saved = () => {
  let value: unknown;
  try {
    value = JSON.parse(localStorage.getItem(launcherConfig.STORAGE_KEY) ?? "null");
  } catch {
    // The defaults below.
  }
  return normalizeSettings(
    value,
    DEFAULT_SETTINGS,
    { timeFormat: () => "12", tempUnit: () => "C" },
    launcherConfig.SPEED,
  );
};

const settings = saved();
const language = resolveSaduLanguage(settings.language, navigator.languages);
setSaduLanguage(language);
setClockHours(settings.timeFormat);
setHijriShift(settings.saduHijriShift);
document.documentElement.lang = language;
document.documentElement.dir = language === "ar" ? "rtl" : "ltr";

const MINUTE_MS = 60000;
const Idle = () => {
  const [now, setNow] = useState(Date.now());
  const data = useDashboardData(true, settings.showWeather, {
    includeNassr: true,
    teams: settings.saduTeams,
    city: settings.saduCity,
    matchesEnabled: settings.saduShowMatches,
  });
  useEffect(() => {
    let timer = 0;
    const tick = () => {
      setNow(Date.now());
      timer = window.setTimeout(tick, MINUTE_MS - (Date.now() % MINUTE_MS) + 50);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <SaduIdleCard
      now={now}
      showTime={settings.showTime}
      showDate={settings.showDate}
      weather={data.weather?.current}
      matches={settings.saduShowMatches ? bothTeams(data.hilal ?? [], data.nassr ?? []) : undefined}
    />
  );
};
render(<Idle />, document.body);
