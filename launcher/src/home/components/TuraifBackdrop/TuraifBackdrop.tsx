import { useEffect, useLayoutEffect, useRef } from "preact/hooks";

import { useStore, useStoreSelector } from "../../../shared/hooks/useStore";
import { TURAIF_HEIGHT, TURAIF_WIDTH } from "../../../shared/turaif/turaifPainter";
import { turaifScene } from "../../../shared/turaif/turaifScene";
import { turaifMoment } from "../../../shared/turaif/turaifTimeline";
import type { HomeEnvironment } from "../../types";
import { getPrayers, hijriDay, setHijriShift, setSaduCity } from "../SaduDashboard/dashboardData";

import styles from "./TuraifBackdrop.module.css";

/** A new picture waits until the remote has been quiet this long, so it never lands on a moving screen. */
const QUIET_MS = 1500;

/** The living Turaif wallpaper: one still canvas, drawn again only when the minute changes what the sky shows. */
export const TuraifBackdrop = ({ env }: { env: HomeEnvironment }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const calm = useRef<HTMLCanvasElement>(null);
  const now = useStore(env.status.time);
  const city = useStoreSelector(env.settings, (settings) => settings.saduCity);
  const hijriShift = useStoreSelector(env.settings, (settings) => settings.saduHijriShift);
  const clarity = useStoreSelector(env.settings, (settings) => settings.saduGlassClarity);
  useLayoutEffect(() => turaifScene.setClarity(clarity), [clarity]);
  useEffect(() => (canvas.current ? turaifScene.attach(canvas.current, calm.current) : undefined), []);
  const pressedAt = useRef(0);
  useEffect(() => {
    const pressed = () => {
      pressedAt.current = Date.now();
    };
    window.addEventListener("keydown", pressed, true);
    return () => window.removeEventListener("keydown", pressed, true);
  }, []);
  useEffect(() => {
    let timer = 0;
    // The clock store ticks once a minute; on a return to Home it may still hold the minute Home was left.
    const draw = () => {
      window.clearTimeout(timer);
      // Under the idle screen nobody sees the sky: it is brought up to date when the screen wakes.
      if (document.hidden || document.body.hasAttribute("data-sadu-idle-on")) {
        return;
      }
      const time = Date.now();
      const quiet = time - pressedAt.current;
      if (quiet >= 0 && quiet < QUIET_MS) {
        timer = window.setTimeout(draw, QUIET_MS - quiet);
        return;
      }
      setSaduCity(city);
      setHijriShift(hijriShift);
      const [fajr, sunrise, dhuhr, asr, maghrib, isha] = getPrayers(time).map((entry) => entry.at);
      void turaifScene.show(turaifMoment(time, { fajr, sunrise, dhuhr, asr, maghrib, isha }), hijriDay(time));
    };
    draw();
    // Coming back from an app the TV is busy redrawing Home: the sky follows a moment later.
    const returned = () => {
      pressedAt.current = Date.now();
      draw();
    };
    document.addEventListener("visibilitychange", returned);
    document.addEventListener("sadu-idle-end", returned);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", returned);
      document.removeEventListener("sadu-idle-end", returned);
    };
  }, [now, city, hijriShift]);
  return (
    <>
      <canvas ref={canvas} class={styles.picture} width={TURAIF_WIDTH} height={TURAIF_HEIGHT} data-turaif />
      <canvas ref={calm} class={styles.calm} width={480} height={270} data-turaif-calm />
    </>
  );
};
