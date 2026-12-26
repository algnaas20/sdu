import { createPortal } from "preact/compat";
import { useEffect, useRef, useState } from "preact/hooks";

import { useTranslation } from "../../../shared/i18n/useTranslation";
import { takeCallKeys } from "../../../shared/prayer/callKeys";
import { playAdhan } from "../../../shared/prayer/playAdhan";
import { dueMoment, NOTICE_MS, type PrayerMoment, type PrayerPlan } from "../../../shared/prayer/prayerCall";
import { GlassSurface } from "../../../shared/turaif/GlassSurface/GlassSurface";
import { tvSystem } from "../../../shared/tvSystem";

import styles from "./PrayerCall.module.css";

const TRY_CALL = "sadu-prayer-try";
/** Settings ask to see and hear it at once: the dawn's own adhan, or the one of the other prayers. */
export const tryCall = (fajr: boolean) => window.dispatchEvent(new CustomEvent(TRY_CALL, { detail: fajr }));
const LONG_MS = 2 ** 31 - 1;

/**
 * The call to prayer while Home is on the screen, over the idle card as well: whose prayer it is, and the adhan with it.
 * Any key ends it. Where the TV itself calls over everything (Android's service) the page keeps quiet.
 */
export const PrayerCall = ({ onCalling, plan }: { onCalling(calling: boolean): void; plan: PrayerPlan }) => {
  const { t } = useTranslation();
  const [moment, setMoment] = useState<PrayerMoment>();
  const [part, setPart] = useState(0);
  const called = useRef(0);
  const brought = useRef(false);
  const latest = useRef(plan);
  latest.current = plan;

  useEffect(() => {
    let timer = 0;
    const next = () => {
      window.clearTimeout(timer);
      const now = Date.now();
      const { moments } = latest.current;
      if (!document.hidden && !tvSystem().prayers?.everywhere()) {
        const due = dueMoment(moments, now, called.current);
        if (due) {
          called.current = due.at;
          setMoment(due);
        }
      }
      const coming = moments.find(({ at }) => at > now);
      if (coming) {
        timer = window.setTimeout(next, Math.min(LONG_MS, coming.at - now + 50));
      }
    };
    const seen = () => {
      if (document.hidden) {
        window.clearTimeout(timer);
        return;
      }
      // What began while another app was in front was told there, unless Home was brought up for it.
      const since = Date.now();
      const wanted = tvSystem().prayers?.wanted?.() ?? Promise.resolve(false);
      void wanted.then((asked) => {
        if (asked) {
          brought.current = true;
          called.current = 0;
        } else {
          called.current = Math.max(called.current, since);
        }
        next();
      });
    };
    next();
    document.addEventListener("visibilitychange", seen);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", seen);
    };
  }, [plan]);

  useEffect(() => {
    const look = ({ detail }: Event & { detail?: boolean }) => {
      const fajr = detail === true;
      const prayers = tvSystem().prayers;
      if (prayers?.sample && prayers.everywhere()) {
        prayers.sample(fajr);
        return;
      }
      const first = latest.current.moments.find((one) => one.fajr === fajr);
      if (first) {
        setMoment({ ...first });
      }
    };
    window.addEventListener(TRY_CALL, look);
    return () => window.removeEventListener(TRY_CALL, look);
  }, []);

  useEffect(() => {
    if (!moment) {
      return;
    }
    onCalling(true);
    setPart(0);
    const over = () => setMoment(undefined);
    const sound = moment.fajr ? latest.current.fajr : latest.current.usual;
    let timer = 0;
    const quiet = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(over, NOTICE_MS);
    };
    // The first words have to be read even where the sound does not come.
    const stop = sound && playAdhan(sound, { ended: (played) => (played ? over() : quiet()), went: setPart });
    if (!sound) {
      quiet();
    }
    const release = takeCallKeys(() => {
      over();
      return true;
    });
    window.addEventListener("sdu-home", over);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("sdu-home", over);
      release();
      stop?.();
      onCalling(false);
      if (brought.current) {
        brought.current = false;
        tvSystem().prayers?.back?.();
      }
    };
  }, [moment, onCalling]);

  if (!moment) {
    return null;
  }
  const by = (moment.fajr ? plan.fajr : plan.usual)?.by;
  return createPortal(
    <aside class={styles.call} role="alert" data-prayer-call>
      <GlassSurface depth={0.16} />
      <span class={styles.title}>{plan.words.title}</span>
      <strong>{moment.name}</strong>
      <time>{moment.time}</time>
      {by && <span class={styles.by}>{by}</span>}
      <span class={styles.band} aria-hidden="true">
        <i style={{ transform: `scaleX(${1 - part})` }} />
      </span>
      <small>{t(plan.usual ? "prayer.stop" : "prayer.hide")}</small>
    </aside>,
    document.body,
  );
};
