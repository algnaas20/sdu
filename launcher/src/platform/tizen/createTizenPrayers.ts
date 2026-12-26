import type { PrayerPlan, TvPrayers } from "../../shared/prayer/prayerCall";

import { parseIdleRequest } from "./saduIdleHost";
import { requestSaduSystem, requestSaduSystemResult, saveSaduText, untilTaken } from "./saduSystem";

/**
 * The call to prayer over other apps on a Samsung. The watcher keeps the time (sdu/watcher/SaduPrayers.cs): with the
 * adhan it brings Home to the front, as it does for the idle screen (saduIdleHost.ts), and the page calls; without a
 * voice SDU's menu process shows the notice over the film.
 *   request  watcher -> Home   a token: the moment it asked, epoch ms
 *   shown    Home -> watcher   the same token
 *   wake     Home -> watcher   the call is over: bring back the app that was on screen
 */
const FILES = "/tmp/sadu-prayer-";

export const createTizenPrayers = (): TvPrayers => {
  let stopSending: (() => void) | undefined;
  let sent = "";
  return {
    everywhere: () => false,
    configure(plan: PrayerPlan) {
      const text = JSON.stringify(plan);
      if (text === sent) {
        return;
      }
      sent = text;
      stopSending?.();
      stopSending = untilTaken("Prayer plan", () => saveSaduText("prayer-plan", text));
    },
    async wanted() {
      try {
        const reply = await requestSaduSystemResult("/exec", {
          cmd: `cat ${FILES}request 2>/dev/null; rm -f ${FILES}request`,
        });
        const token = parseIdleRequest(reply?.output, Date.now());
        if (!token) {
          return false;
        }
        await requestSaduSystem("/exec", { cmd: `rm -f ${FILES}wake; printf %s ${token} > ${FILES}shown` });
        return true;
      } catch (error) {
        console.warn("Prayer over apps", error);
        return false;
      }
    },
    back() {
      requestSaduSystem("/exec", { cmd: `printf wake > ${FILES}wake` }).catch((error: unknown) =>
        console.warn("Prayer over apps", error),
      );
    },
  };
};
