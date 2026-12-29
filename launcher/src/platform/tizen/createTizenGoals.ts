import type { TvGoals } from "../../shared/goals/goals";

import type { ReadonlyTizenFilesystem } from "./readonlyFilesystem";
import { untilTaken } from "./saduSystem";
import { createServiceLine } from "./serviceLine";

/**
 * Goals on a Samsung: SDU's own service watches the scores (service/cameras/goals.ts), the watcher weighs them against
 * what is on the screen (sdu/watcher/SaduGoals.cs), and the menu's process shows the notice.
 */
export const createTizenGoals = (files: ReadonlyTizenFilesystem | undefined): TvGoals => {
  const line = createServiceLine({ files });
  let stopSending: (() => void) | undefined;
  let sent = "";
  return {
    configure(plan) {
      const text = JSON.stringify(plan);
      if (text === sent) {
        return;
      }
      sent = text;
      stopSending?.();
      stopSending = untilTaken("Goals", async () => {
        if ((await line.send("goals", plan)) === undefined) {
          throw new Error("The service did not take them");
        }
      });
    },
  };
};
