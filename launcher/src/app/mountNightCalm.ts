import type { SettingsService } from "../contracts/preferences";
import { calmNow } from "../home/components/SaduDashboard/dashboardData";

import styles from "./NightCalm.module.css";

/** The clock of a waiting page stands still while the TV sleeps. */
const LOOK_MS = 5 * 60_000;

/** At night SDU's own pages are dimmer and warmer, when he wants it (shared/nightCalm.ts). */
export const mountNightCalm = (document: Document, settings: Pick<SettingsService, "getSnapshot" | "subscribe">) => {
  const window = document.defaultView as Window;
  const layer = document.createElement("div");
  layer.className = styles.calm;
  layer.hidden = true;
  layer.setAttribute("aria-hidden", "true");
  layer.setAttribute("data-night-calm", "");
  document.body.append(layer);
  let timer: number | undefined;
  const look = () => {
    window.clearTimeout(timer);
    if (!settings.getSnapshot().saduNightCalm) {
      layer.hidden = true;
      return;
    }
    const { calm, until } = calmNow(Date.now());
    layer.hidden = !calm;
    timer = window.setTimeout(look, Math.max(1000, Math.min(LOOK_MS, until - Date.now())));
  };
  look();
  const unsubscribe = settings.subscribe(look);
  document.addEventListener("visibilitychange", look);
  return () => {
    window.clearTimeout(timer);
    unsubscribe();
    document.removeEventListener("visibilitychange", look);
    layer.remove();
  };
};
