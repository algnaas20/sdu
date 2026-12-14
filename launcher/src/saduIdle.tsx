import { render } from "preact";
import { useEffect, useState } from "preact/hooks";

import { setClockHours, setSaduLanguage, useDashboardData } from "./home/components/SaduDashboard/dashboardData";
import { SaduIdleCard } from "./home/components/SaduDashboard/SaduIdleCard";
import { readSaduIdleChoices, type SaduIdleChoices } from "./platform/tizen/saduIdleChoices";
import { markSaduIdleWake } from "./platform/tizen/saduIdleWake";

const CLOCK_INTERVAL_MS = 15000;
const Idle = () => {
  const [now, setNow] = useState(Date.now());
  const [visible, setVisible] = useState(!document.hidden);
  // The owner's teams, city and clock come from Home (see saduIdleChoices); until they arrive, the defaults.
  const [choices, setChoices] = useState<SaduIdleChoices>();
  setClockHours(choices?.timeFormat ?? "12");
  const language = choices?.language ?? "ar";
  setSaduLanguage(language);
  document.documentElement.lang = language;
  document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  const data = useDashboardData(visible, true, {
    includeNassr: false,
    teams: choices?.teams,
    city: choices?.city,
  });
  useEffect(() => {
    const clock = window.setInterval(() => setNow(Date.now()), CLOCK_INTERVAL_MS);
    void readSaduIdleChoices().then((saved) => saved && setChoices(saved));
    let wakeTimer = 0;
    const close = () => {
      const app = (
        window as Window & { tizen?: { application?: { getCurrentApplication(): { exit(): void } } } }
      ).tizen?.application?.getCurrentApplication();
      app?.exit();
    };
    const exit = (event: KeyboardEvent | PointerEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      window.clearTimeout(wakeTimer);
      // Keep this window until release so the wake key cannot seek the underlying video.
      wakeTimer = window.setTimeout(() => markSaduIdleWake(close), event.type.endsWith("up") ? 60 : 600);
    };
    const hidden = () => {
      setVisible(!document.hidden);
      if (document.hidden) {
        close();
      }
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("keydown", exit, true);
    window.addEventListener("keyup", exit, true);
    window.addEventListener("pointerdown", exit, true);
    window.addEventListener("pointerup", exit, true);
    return () => {
      window.clearInterval(clock);
      window.clearTimeout(wakeTimer);
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("keydown", exit, true);
      window.removeEventListener("keyup", exit, true);
      window.removeEventListener("pointerdown", exit, true);
      window.removeEventListener("pointerup", exit, true);
    };
  }, []);
  return (
    <SaduIdleCard
      now={now}
      weather={data.weather?.current}
      hilal={data.hilal}
      teamLabel={choices?.teams[0][choices.language]}
    />
  );
};
render(<Idle />, document.body);
