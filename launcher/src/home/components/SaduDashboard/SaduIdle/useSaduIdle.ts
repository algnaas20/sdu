import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

import { confirmIdleShown, leaveIdle, takeIdleRequest, wakeFromIdle } from "../../../../platform/tizen/saduIdleHost";
import { tvSystem } from "../../../../shared/tvSystem";

const MINUTE_MS = 60 * 1000;
/** If the watcher does not bring the last app back in this time, the owner sees Home rather than a black screen. */
const RETURN_MS = 6000;
/** The watcher bringing Home to the front can reach the page as the same event a press of the Home key sends. */
const ARRIVAL_MS = 2000;

/** Why the idle screen is up: Home was left alone, or the watcher asked for it over another app. */
type IdleReason = "home" | "over";

/**
 * One idle screen for Home and for every app over it. `enabled` and `minutes` are the owner's choices for Home;
 * over other apps the watcher keeps the time (on Android, the system's own screen saver does).
 */
export const useSaduIdle = ({
  enabled,
  minutes,
  mediaPlaying,
  busy = false,
}: {
  /** A camera fills the screen, or a prayer is called: the wait begins anew when that is over, without a key. */
  busy?: boolean;
  enabled: boolean;
  mediaPlaying(): boolean;
  minutes: number;
}) => {
  const [reason, setReason] = useState<IdleReason>();
  const reasonNow = useRef<IdleReason>();
  reasonNow.current = reason;
  const latestPlaying = useRef(mediaPlaying);
  latestPlaying.current = () => busy || mediaPlaying();
  const returning = useRef(0);
  const shownAt = useRef(0);
  /** Starts the wait of Home left alone again; set while the owner has the idle screen on. */
  const restart = useRef<() => void>();

  const end = useCallback(() => {
    window.clearTimeout(returning.current);
    returning.current = 0;
    setReason(undefined);
    // Nobody may touch the TV again after the key that ended it.
    restart.current?.();
  }, []);

  /** A key or a click. Over another app the screen stays black until that app is back in front. */
  const wake = useCallback(() => {
    if (reasonNow.current !== "over") {
      end();
      return;
    }
    if (!returning.current) {
      returning.current = window.setTimeout(end, RETURN_MS);
      void wakeFromIdle().then((appComes) => {
        if (!appComes && reasonNow.current === "over") {
          end();
        }
      });
    }
  }, [end]);

  // Home left alone.
  useEffect(() => {
    if (!enabled) {
      return;
    }
    let timer = 0;
    const reset = () => {
      window.clearTimeout(timer);
      if (!document.hidden && !latestPlaying.current()) {
        timer = window.setTimeout(() => {
          if (latestPlaying.current()) {
            reset();
          } else if (!tvSystem().systemIdle?.()) {
            // Asked now, not at the start: the TV's own screen saver may have become SDU's since.
            setReason((current) => current ?? "home");
          }
        }, minutes * MINUTE_MS);
      }
    };
    restart.current = reset;
    reset();
    // On the window, before a sheet or the idle screen takes the key for itself (SaduDashboard).
    const events = ["keydown", "pointerdown", "play", "pause", "ended"] as const;
    events.forEach((name) => window.addEventListener(name, reset, true));
    document.addEventListener("visibilitychange", reset);
    const unsubscribeFireplace = window.Fireplace?.subscribe?.(reset);
    return () => {
      window.clearTimeout(timer);
      restart.current = undefined;
      events.forEach((name) => window.removeEventListener(name, reset, true));
      document.removeEventListener("visibilitychange", reset);
      unsubscribeFireplace?.();
    };
  }, [enabled, minutes]);

  // The Back that closed a camera came while it was still there: nothing else would start the wait.
  useEffect(() => {
    if (!busy) {
      restart.current?.();
    }
  }, [busy]);

  // Android: SDU left the screen (another app, its own key on the remote) or the Home key called it to the front.
  useEffect(() => {
    if (tvSystem().samsungFeatures) {
      return;
    }
    const left = () => document.hidden && end();
    document.addEventListener("visibilitychange", left);
    window.addEventListener("sdu-home", end);
    return () => {
      document.removeEventListener("visibilitychange", left);
      window.removeEventListener("sdu-home", end);
    };
  }, [end]);

  // Asked for by the watcher, over another app.
  useEffect(() => {
    if (!tvSystem().samsungFeatures) {
      return;
    }
    let live = true;
    const visible = () => {
      if (document.hidden) {
        if (reasonNow.current === "over" && !returning.current) {
          // Another app came to the front by itself (its own key on the remote).
          void leaveIdle();
        }
        window.clearTimeout(returning.current);
        returning.current = 0;
        setReason(undefined);
        return;
      }
      void takeIdleRequest().then((token) => {
        if (live && token && !document.hidden) {
          shownAt.current = Date.now();
          setReason("over");
          void confirmIdleShown(token);
        }
      });
    };
    // The Home key while Home already lies in front, as the idle screen: the owner wants Home itself.
    const asked = () => {
      if (reasonNow.current === "over" && !returning.current && Date.now() - shownAt.current > ARRIVAL_MS) {
        void leaveIdle();
        end();
      }
    };
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("appcontrol", asked);
    // A Home the watcher had to start for this is on screen from the first moment: no change of sight tells it.
    if (!document.hidden) {
      visible();
    }
    return () => {
      live = false;
      window.clearTimeout(returning.current);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("appcontrol", asked);
    };
  }, [end]);

  // Nothing under the idle screen is worth drawing (TuraifBackdrop reads this).
  useLayoutEffect(() => {
    if (reason) {
      document.body.setAttribute("data-sadu-idle-on", "true");
      return () => {
        document.body.removeAttribute("data-sadu-idle-on");
        document.dispatchEvent(new Event("sadu-idle-end"));
      };
    }
  }, [reason]);

  return { idle: reason !== undefined, wake, end };
};
