/* eslint-disable no-param-reassign -- a canvas is drawn by setting its context */
import { render } from "preact";

import { createTranslations } from "../../shared/i18n/createTranslations";
import { greeting } from "../../shared/mark/greeting";
import { Name } from "../../shared/mark/Name";
import { glow, stars } from "../../shared/turaif/turaifPainter";
import { loadImage } from "../../shared/turaif/turaifScene";
import { CALM_AFTER_MS, CALM_BEFORE_MS, FADE_MS, type Greeting, whenCalm } from "../mountWelcome";

import styles from "./Day.module.css";
import { DAY_SECONDS, type DayMoment, dayMoment, hourAt, LANDS, SKIES } from "./dayTimeline";

/** "due" from the very first start on, "seen" once Home has been built behind the day. */
const DAY = "samhan.day";
/** Written by every version since 2.0.0 whenever it is on the screen (mountWelcome.tsx). */
const GREETED = "samhan.greeted";
/**
 * True on a TV where no Samhan has ever run, until the day has gone by there. Whoever comes with an update has at least been
 * greeted before; that he counts as new for the questions (isNewTv) says nothing, for that mark is never taken away.
 */
export const dayIsDue = (storage: Pick<Storage, "getItem" | "setItem">, settingsKey: string) => {
  try {
    if ([DAY, GREETED, settingsKey].every((key) => storage.getItem(key) === null)) {
      storage.setItem(DAY, "due");
    }
    return storage.getItem(DAY) === "due";
  } catch {
    return false;
  }
};
export const daySeen = (storage: Pick<Storage, "setItem">) => {
  try {
    storage.setItem(DAY, "seen");
  } catch {
    // It comes once more then.
  }
};
const DAY_MS = DAY_SECONDS * 1000;
/** So many places are worked out along the way; between two of them the graphics chip goes on by itself. */
const PLACES = 96;
const CLOCK_MS = 100;
/** The welcome comes up over the night, and only then Home is built behind it: that stops a modest TV for a moment. */
const HAIL_AT = 14.2;
const HAIL_MS = 500;
/** Nobody presses anything: the page does not stand on an OLED screen for the whole evening. */
const STAND_MS = 2 * 60 * 1000;
/** Without its pictures there is no day, and he is not kept waiting for one. */
const LOAD_MS = 6000;
const ARROWS = [37, 38, 39, 40];

const WORDS = [
  { from: 1.4, to: 4.8, title: "day.fajr", text: "day.fajrText" },
  { from: 5.6, to: 8.6, title: "day.noon", text: "day.noonText" },
  { from: 9.5, to: 12.4, title: "day.maghrib", text: "day.maghribText" },
] as const;

type Picture = CanvasImageSource & { readonly height: number; readonly width: number };

const drawOn = (canvas: HTMLCanvasElement, draw: (context: CanvasRenderingContext2D) => void) => {
  const context = canvas.getContext("2d");
  if (context) {
    draw(context);
  }
};
/** The sun high in the sky, and the large orange one at the horizon: the day goes from one to the other. */
const drawSun = (canvas: HTMLCanvasElement, low: boolean) =>
  drawOn(canvas, (context) => {
    const middle = { x: 780, y: 780 };
    const colour = low ? "255,158,78" : "255,236,196";
    const radius = low ? 66 : 44;
    context.scale(0.5, 0.5);
    glow(context, middle, low ? 780 : 560, colour, 0.55);
    glow(context, middle, 180, "255,232,190", 0.34);
    const disc = context.createRadialGradient(780, 780, radius * 0.7, 780, 780, radius);
    disc.addColorStop(0, low ? "rgba(255,248,218,1)" : "rgba(255,253,242,1)");
    disc.addColorStop(1, `rgba(${colour},0)`);
    context.fillStyle = disc;
    context.fillRect(780 - radius, 780 - radius, radius * 2, radius * 2);
  });
const drawMoon = (canvas: HTMLCanvasElement, moon: Picture) =>
  drawOn(canvas, (context) => {
    glow(context, { x: 360, y: 360 }, 360, "150,176,235", 0.28);
    context.drawImage(moon, 298, 298, 124, 124);
  });
const drawStars = (canvas: HTMLCanvasElement) =>
  drawOn(canvas, (context) => {
    context.fillStyle = "#f3ecdd";
    for (const { light, size, x, y } of stars) {
      context.globalAlpha = Math.max(0, light * Math.min(1, (680 - y) / 260));
      context.beginPath();
      context.arc(x, y, size, 0, Math.PI * 2);
      context.fill();
    }
  });

/** Neither replaceChildren (Chromium 86) nor toggleAttribute (69): the oldest TVs know both not. */
const fill = (element: HTMLElement, ...content: (Node | string)[]) => {
  element.textContent = "";
  element.append(...content);
};
const mark = (element: HTMLElement, shown: boolean) => {
  if (shown) {
    element.setAttribute("data-shown", "");
  } else {
    element.removeAttribute("data-shown");
  }
};

const at = ({ x, y }: { readonly x: number; readonly y: number }) =>
  `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;

interface Options {
  /** The launcher has no words of its own yet: they come with Home, which is built behind the welcome. */
  readonly language: string;
  readonly seen: () => void;
}

/**
 * The first thing on a TV that Samhan is new on (D-159, D-161): one day over Turaif in sixteen seconds, with what Samhan does
 * at its hours, and a welcome at the end. The first key hurries it to the welcome, the next one opens Home. It takes the
 * place of the greeting (mountWelcome.tsx), and whoever comes with an update never sees it.
 */
export const introduceDay =
  ({ language, seen }: Options) =>
  (document: Document, { done, held, landed }: Greeting) => {
    const { t } = createTranslations(language).getSnapshot();
    const window = document.defaultView as Window;
    const host = document.createElement("div");
    host.setAttribute("data-welcome", "");
    host.setAttribute("data-day", "");
    render(
      <div class={styles.ground} dir={language === "ar" ? "rtl" : "ltr"} lang={language}>
        {SKIES.map((scene, index) => (
          <canvas class={styles.sky} data-sky={scene} key={index} width={2} height={108} />
        ))}
        <canvas class={styles.stars} data-stars="" width={1920} height={700} />
        <canvas class={styles.sun} data-sun-low="false" width={780} height={780} />
        <canvas class={styles.sun} data-sun-low="true" width={780} height={780} />
        <canvas class={styles.moon} data-moon="" width={720} height={720} />
        {LANDS.map((scene, index) => (
          <canvas class={styles.land} data-land={scene} key={index} width={1920} height={580} />
        ))}
        <div class={styles.clock} data-day-clock="" />
        <p class={styles.word} data-day-word="" />
        <div class={styles.hail} data-day-hail="">
          <div class={styles.name}>
            <Name />
          </div>
          <p>{t("day.hail")}</p>
          <button type="button" class={styles.go} tabIndex={-1} onClick={() => press()}>
            {t("day.go")}
          </button>
        </div>
      </div>,
      host,
    );
    document.body.append(host);
    greeting.set(true);
    const ground = host.firstElementChild as HTMLElement;
    const all = <T extends HTMLElement>(name: string) => Array.from(host.querySelectorAll<T>(`[${name}]`));
    const [clock] = all("data-day-clock");
    const [word] = all("data-day-word");
    const [hail] = all("data-day-hail");
    const [high, low] = all("data-sun-low");
    /** Everything that moves or changes its light, and how it looks at a moment of the day. */
    const parts: readonly (readonly [element: HTMLElement, frame: (moment: DayMoment) => Keyframe])[] = [
      ...all("data-sky").map((element, index) => [element, ({ sky }: DayMoment) => ({ opacity: sky[index] })] as const),
      ...all("data-land").map(
        (element, index) => [element, (moment: DayMoment) => ({ opacity: moment.land[index] })] as const,
      ),
      [all("data-stars")[0], (moment) => ({ opacity: moment.stars })],
      [high, ({ sun }) => ({ opacity: sun.light * (1 - sun.low), transform: at(sun) })],
      [low, ({ sun }) => ({ opacity: sun.light * sun.low, transform: at(sun) })],
      [all("data-moon")[0], ({ moon }) => ({ opacity: moon.light, transform: at(moon) })],
    ];
    const timers: number[] = [];
    let began = 0;
    let ticking: number | undefined;
    let state: "film" | "leaving" | "standing" | "waiting" = "waiting";
    let ready = false;
    let over = false;
    let stopWaiting: (() => void) | undefined;

    const land = () => {
      if (!ready) {
        ready = true;
        seen();
        landed();
      }
    };
    const end = () => {
      over = true;
      timers.forEach((id) => window.clearTimeout(id));
      window.clearInterval(ticking);
      stopWaiting?.();
      window.removeEventListener("keydown", onKey, true);
      render(null, host);
      host.remove();
      greeting.set(false);
      done();
    };
    const fade = () => {
      ground.setAttribute("data-leaving", "");
      timers.push(window.setTimeout(end, FADE_MS));
    };
    const leave = () => {
      if (state === "leaving") {
        return;
      }
      state = "leaving";
      if (ready) {
        fade();
      } else {
        land();
        stopWaiting = whenCalm(window, CALM_AFTER_MS, fade);
      }
    };

    const show = (seconds: number) => {
      const five = Math.floor(hourAt(seconds) * 12) * 5;
      const hour = Math.floor(five / 60) % 24;
      const time = `${hour % 12 || 12}:${String(five % 60).padStart(2, "0")}`;
      if (clock.getAttribute("data-time") !== time) {
        clock.setAttribute("data-time", time);
        const period = document.createElement("small");
        period.textContent = t(hour < 12 ? "day.am" : "day.pm");
        fill(clock, time, period);
      }
      const now = WORDS.find(({ from, to }) => seconds >= from && seconds < to);
      if (now && word.getAttribute("data-day-word") !== now.title) {
        word.setAttribute("data-day-word", now.title);
        const title = document.createElement("b");
        title.textContent = t(now.title);
        fill(word, title, t(now.text));
      }
      mark(word, now !== undefined);
      mark(hail, seconds >= HAIL_AT);
    };
    /** The night stands, the welcome is up; Home is built behind it. */
    const stand = () => {
      if (state !== "film" && state !== "waiting") {
        return;
      }
      state = "standing";
      window.clearInterval(ticking);
      timers.forEach((id) => window.clearTimeout(id));
      // First of all the way out: whatever fails below, Home comes.
      timers.push(window.setTimeout(land, HAIL_MS), window.setTimeout(leave, STAND_MS));
      // Over whatever still moves: the night, the moon high.
      const last = dayMoment(hourAt(DAY_SECONDS));
      parts.forEach(([element, frame]) => element.animate([frame(last), frame(last)], { duration: 1, fill: "both" }));
      show(DAY_SECONDS);
    };
    const press = () => {
      if (state === "standing") {
        leave();
      } else {
        stand();
      }
    };
    function onKey(event: KeyboardEvent) {
      event.stopImmediatePropagation();
      event.preventDefault();
      // A key that is held down hurries the film, and not the welcome after it as well.
      if (state !== "standing" || (!event.repeat && ARROWS.indexOf(event.keyCode) < 0)) {
        press();
      }
    }

    const roll = () => {
      if (over || state !== "waiting") {
        return;
      }
      state = "film";
      const moments = Array.from({ length: PLACES + 1 }, (_place, index) =>
        dayMoment(hourAt((DAY_SECONDS * index) / PLACES)),
      );
      parts.forEach(([element, frame]) => element.animate(moments.map(frame), { duration: DAY_MS, fill: "both" }));
      began = window.performance.now();
      ticking = window.setInterval(() => {
        const seconds = Math.min(DAY_SECONDS, (window.performance.now() - began) / 1000);
        show(seconds);
        if (seconds >= DAY_SECONDS) {
          stand();
        }
      }, CLOCK_MS);
    };

    const load = Promise.all([
      loadImage("moon.webp"),
      ...SKIES.map((scene) => loadImage(scene + "-sky.webp")),
      ...LANDS.map((scene) => loadImage(scene + "-land.webp")),
    ]).then(([moon, ...pictures]) => {
      if (over) {
        return;
      }
      all<HTMLCanvasElement>("data-sky").forEach((canvas, index) =>
        drawOn(canvas, (context) => context.drawImage(pictures[index], 0, 0, 2, 108)),
      );
      all<HTMLCanvasElement>("data-land").forEach((canvas, index) =>
        drawOn(canvas, (context) => context.drawImage(pictures[SKIES.length + index], 0, 0)),
      );
      all<HTMLCanvasElement>("data-sun-low").forEach((canvas, index) => drawSun(canvas, index === 1));
      drawMoon(all<HTMLCanvasElement>("data-moon")[0], moon);
      drawStars(all<HTMLCanvasElement>("data-stars")[0]);
    });
    const play = () => {
      timers.push(window.setTimeout(leave, LOAD_MS));
      void load.then(
        () => {
          if (!over && state === "waiting") {
            timers.forEach((id) => window.clearTimeout(id));
            stopWaiting = whenCalm(window, CALM_BEFORE_MS, roll);
          }
        },
        () => leave(),
      );
    };
    if (!held) {
      play();
    }
    // Last, so that a page that could not be made leaves no deaf remote behind.
    window.addEventListener("keydown", onKey, true);
    return { end, play };
  };
