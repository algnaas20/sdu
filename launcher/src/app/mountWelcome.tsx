import { render } from "preact";

import { greeting } from "../shared/mark/greeting";
import { Name } from "../shared/mark/Name";
import { LETTERS_WIDTH, SEATS, SEEN } from "../shared/mark/shapes";

import styles from "./Welcome/Welcome.module.css";

/** Android says so when the screen comes on (MainActivity); the page itself cannot know. */
export const TV_ON = "samhan:tv-on";
/** The screen goes off over Home: the ground is laid then, or he would see Home for a moment before it. */
export const TV_OFF = "samhan:tv-off";
/** The page came back and nobody said that the TV was switched on: the ground goes again. */
const FORGOTTEN_MS = 700;
/** The launcher starts anew within an evening too, after an update or when a film needed its memory: no greeting then. */
export const AWAY_MS = 4 * 60 * 60 * 1000;
/** The page's own clock stands still while the TV sleeps, the time of day does not: apart by this much, it slept. */
export const SLEPT_MS = 5 * 60 * 1000;
const STORE = "samhan.greeted";

const TOOTH_MS = 420;
const TEETH_AT_MS = 100;
/** The seen grows from its first tooth on; the small ones that point down come after the large ones beside them. */
const TOOTH_STEP_MS = 125;
const SMALL_LATE_MS = 180;
const LETTERS_AT_MS = 780;
const LETTERS_MS = 1350;
const LANDED_MS = 2150;
const SWING_MS = 450;
/** The small TV comes as the dot lands. */
const TV_MS = 400;
/** The whole name stands for a moment. */
const STAND_MS = 900;
/** A TV that is busy (it has just been switched on, or builds Home) draws a frame in a second: nothing moves then. */
const CALM_FRAMES = 6;
const CALM_FRAME_MS = 30;
export const CALM_BEFORE_MS = 2500;
export const CALM_AFTER_MS = 5000;
const HOME_MS = 480;
export const FADE_MS = 440;
const FRAMES = 60;

type Point = readonly [x: number, y: number];

const smooth = (part: number) => (part < 0.5 ? 4 * part ** 3 : 1 - (2 - 2 * part) ** 3 / 2);

/** Where the dot steps: down the three teeth, over the meem and the alef, into the noon. Milliseconds after the start. */
const STEPS: readonly (readonly [place: Point, at: number])[] = [
  [SEATS[6], 250],
  [SEATS[5], 600],
  [SEATS[4], 950],
  [SEATS[3], 1250],
  [SEATS[1], 1620],
  [SEATS[0], LANDED_MS],
];

/** Where the dot is, measured from its own letter, and how far it has turned. */
export const dotAt = (ms: number): { turn: number; x: number; y: number } => {
  let step = 0;
  while (step < STEPS.length - 2 && ms > STEPS[step + 1][1]) {
    step += 1;
  }
  const [[fromX, fromY], start] = STEPS[step];
  const [[toX, toY], end] = STEPS[step + 1];
  const part = Math.max(0, Math.min(1, (ms - start) / (end - start)));
  const after = Math.max(0, ms - LANDED_MS) / 1000;
  const swing = ms > LANDED_MS ? Math.exp(-after * 5) * Math.sin(after * 16) * 12 : 0;
  return {
    turn: (1 - Math.max(0, Math.min(1, (ms - STEPS[0][1]) / (LANDED_MS - STEPS[0][1])))) * -450,
    x: fromX + (toX - fromX) * part - SEATS[0][0],
    y: fromY + (toY - fromY) * part - Math.sin(part * Math.PI) * 42 - SEATS[0][1] + swing,
  };
};

const put = (x: number, y: number, turn: number, size: number) =>
  `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${turn.toFixed(1)}deg) scale(${size.toFixed(3)})`;

interface Options {
  /** Plays once instead of the first greeting, on a TV that Samhan is new on (Day/introduceDay.tsx). */
  readonly introduce?: typeof greet;
  readonly now?: () => number;
  /** The middle of what the remote stands on: the dot goes there, and Home takes over. */
  readonly place: () => Point | undefined;
  readonly start: () => void;
  /** A new version greets as well. */
  readonly version: string;
  /** Nothing else has the screen. */
  readonly wanted: () => boolean;
}

const readLast = (text: string | null): { at?: unknown; version?: unknown } => {
  try {
    return (JSON.parse(text ?? "null") as { at?: unknown; version?: unknown } | null) ?? {};
  } catch {
    return {};
  }
};

/** Calls back once the page draws frame after frame again, or after `most` in any case; the answer takes it back. */
export const whenCalm = (window: Window, most: number, then: () => void) => {
  let calm = 0;
  let last = 0;
  let frame = 0;
  const finish = () => {
    window.cancelAnimationFrame(frame);
    window.clearTimeout(limit);
    then();
  };
  const limit = window.setTimeout(finish, most);
  const look = (at: number) => {
    calm = last && at - last < CALM_FRAME_MS ? calm + 1 : 0;
    last = at;
    if (calm >= CALM_FRAMES) {
      finish();
    } else {
      frame = window.requestAnimationFrame(look);
    }
  };
  frame = window.requestAnimationFrame(look);
  return () => {
    window.cancelAnimationFrame(frame);
    window.clearTimeout(limit);
  };
};

let uncovering: (() => void) | undefined;

/** The greeting takes the screen: the cameras, which Android draws over the page, wait. */
export const cover = () => {
  uncovering?.();
  uncovering = undefined;
  greeting.set(true);
};

/**
 * The page has taken the greeting away, but a slow TV that has just built Home still shows its last picture for a second
 * (seen on the G05): the cameras lay over the name then. They come once the page draws evenly again.
 */
export const uncover = (window: Window) => {
  uncovering?.();
  uncovering = whenCalm(window, CALM_AFTER_MS, () => {
    uncovering = undefined;
    greeting.set(false);
  });
};

export interface Greeting {
  readonly done: () => void;
  /** Only the ground, until `play`. */
  readonly held: boolean;
  /** The name is written: what is heavy may be done now, for nothing moves until it is over. */
  readonly landed: () => void;
  readonly place: Options["place"];
}

/**
 * Draws the greeting over everything. It never moves while the launcher works: on the G05 Home is built in frames of more
 * than a second, and he saw the dot stand still in the air. So the ground is there first, the greeting plays once the TV
 * draws evenly, Home is built behind the finished name, and the ground leaves when that is over. Any key ends it at once.
 */
const greet = (document: Document, { done, held, landed, place }: Greeting) => {
  const window = document.defaultView as Window;
  const host = document.createElement("div");
  host.setAttribute("data-welcome", "");
  render(
    <div class={styles.ground}>
      <div class={styles.stage} data-waiting="true">
        <Name />
      </div>
    </div>,
    host,
  );
  document.body.append(host);
  cover();
  const ground = host.firstElementChild as HTMLElement;
  const stage = ground.firstElementChild as HTMLElement;
  const part = (name: string) => host.querySelector<HTMLElement>(`[data-name-part="${name}"]`) as HTMLElement;
  const dot = part("dot");
  const timers: number[] = [];
  let leaving = false;
  let ready = false;
  let stopWaiting: (() => void) | undefined;
  const land = () => {
    if (!ready) {
      ready = true;
      landed();
    }
  };

  const end = () => {
    timers.forEach((id) => window.clearTimeout(id));
    stopWaiting?.();
    window.removeEventListener("keydown", skip, true);
    render(null, host);
    host.remove();
    uncover(window);
    done();
  };
  const leave = (quick: boolean) => {
    if (leaving) {
      return;
    }
    leaving = true;
    stopWaiting?.();
    land();
    const to = quick ? undefined : place();
    if (to) {
      const box = dot.getBoundingClientRect();
      const [x, y] = [to[0] - box.left - box.width / 2, to[1] - box.top - box.height / 2];
      dot.animate([{ transform: put(0, 0, 0, 1) }, { transform: put(x, y, 180, 0.24) }], {
        duration: HOME_MS,
        easing: "cubic-bezier(0.35, 0.1, 0.2, 1)",
        fill: "forwards",
      });
    }
    const wait = to ? HOME_MS * 0.4 : 0;
    timers.push(
      window.setTimeout(() => ground.setAttribute("data-leaving", ""), wait),
      window.setTimeout(end, wait + FADE_MS),
    );
  };
  // The key only hurries the greeting: it must not open something he cannot see yet.
  function skip(event: KeyboardEvent) {
    event.stopImmediatePropagation();
    event.preventDefault();
    leave(true);
  }
  window.addEventListener("keydown", skip, true);

  const write = () => {
    stage.removeAttribute("data-waiting");
    host.querySelectorAll<HTMLElement>('[data-name-part="tooth"]').forEach((tooth, index) => {
      const small = SEEN[index].down;
      tooth.animate(
        [
          { opacity: 0.01, transform: small ? "translate3d(0, -60px, 0) scale(1, 0.4)" : "scale(1, 0.02)" },
          { opacity: 1, offset: 0.3 },
          { opacity: 1, transform: "none" },
        ],
        {
          delay: TEETH_AT_MS + index * TOOTH_STEP_MS + (small ? SMALL_LATE_MS : 0),
          duration: TOOTH_MS,
          easing: "cubic-bezier(0.34, 1.5, 0.64, 1)",
          fill: "backwards",
        },
      );
    });
    // The letters stand; a window slides over them against its own content, so they are written from the right.
    const slide = (name: string, from: number) =>
      part(name).animate([{ transform: `translate3d(${from}px, 0, 0)` }, { transform: "translate3d(0, 0, 0)" }], {
        delay: LETTERS_AT_MS,
        duration: LETTERS_MS,
        easing: "cubic-bezier(0.5, 0, 0.4, 1)",
        fill: "backwards",
      });
    slide("window", LETTERS_WIDTH);
    slide("letters", -LETTERS_WIDTH);
    part("tv").animate(
      [
        { opacity: 0.01, transform: "translate3d(36px, 0, 0)" },
        { opacity: 1, transform: "translate3d(0, 0, 0)" },
      ],
      { delay: LANDED_MS - TV_MS / 2, duration: TV_MS, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)", fill: "backwards" },
    );
    const whole = LANDED_MS + SWING_MS;
    dot.animate(
      Array.from({ length: FRAMES + 1 }, (_, frame) => {
        const ms = (whole * frame) / FRAMES;
        const { x, y, turn } = dotAt(ms);
        return { transform: put(x, y, turn, Math.max(0.01, smooth(Math.max(0, Math.min(1, (ms - 60) / 340))))) };
      }),
      { duration: whole, fill: "backwards" },
    );
    timers.push(
      window.setTimeout(() => {
        const since = window.performance.now();
        land();
        stopWaiting = whenCalm(window, CALM_AFTER_MS, () => {
          timers.push(
            window.setTimeout(
              () => leave(false),
              Math.max(0, STAND_MS - SWING_MS - (window.performance.now() - since)),
            ),
          );
        });
      }, whole),
    );
  };
  const play = () => {
    stopWaiting = whenCalm(window, CALM_BEFORE_MS, write);
  };
  if (!held) {
    play();
  }
  return { end, play };
};

/**
 * Greets when the TV is switched on, and when the launcher starts after he has been away. `start` builds Home: at once, or
 * behind the greeting.
 */
export const mountWelcome = (
  document: Document,
  { introduce, now = () => Date.now(), place, start, version, wanted }: Options,
) => {
  const window = document.defaultView as Window;
  const { at, version: greeted } = readLast(window.localStorage.getItem(STORE));
  const away = typeof at !== "number" || now() < at || now() - at >= AWAY_MS || greeted !== version;
  const apart = () => now() - window.performance.now();
  let clocks = apart();
  let first = introduce;
  /** Due, but the launcher started behind something else. */
  let due = away;
  let shown: ReturnType<typeof greet> | undefined;
  /** The ground lies there and waits for the TV to be switched on. */
  let held = false;
  let forgotten: number | undefined;
  let started = false;
  const startOnce = () => {
    if (!started) {
      started = true;
      start();
    }
  };

  const keep = () => window.localStorage.setItem(STORE, JSON.stringify({ at: now(), version }));
  const show = (hold: boolean) => {
    due = false;
    clocks = apart();
    if (held && !hold) {
      held = false;
      window.clearTimeout(forgotten);
      shown?.play();
      return;
    }
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!shown && !still && wanted() && typeof document.body.animate === "function") {
      held = hold;
      const play = first ?? greet;
      first = undefined;
      const wishes: Greeting = {
        done: () => {
          shown = undefined;
          held = false;
        },
        held: hold,
        landed: startOnce,
        place,
      };
      try {
        shown = play(document, wishes);
      } catch (error) {
        // Whatever is wrong with it, nobody is left before an empty screen: Home comes at once.
        document.querySelector("[data-welcome]")?.remove();
        greeting.set(false);
        held = false;
        window.setTimeout(() => {
          throw error;
        });
      }
    }
  };
  const onOn = () => show(false);
  const onOff = () => show(true);
  const onVisible = () => {
    if (document.hidden) {
      keep();
      return;
    }
    if (held) {
      window.clearTimeout(forgotten);
      forgotten = window.setTimeout(() => held && shown?.end(), FORGOTTEN_MS);
    }
    if (due || apart() - clocks >= SLEPT_MS) {
      show(false);
    }
    keep();
  };
  const timer = window.setInterval(() => !document.hidden && keep(), AWAY_MS / 8);
  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener(TV_ON, onOn);
  window.addEventListener(TV_OFF, onOff);
  if (!document.hidden) {
    if (due) {
      show(false);
    }
    keep();
  }
  if (!shown) {
    startOnce();
  }
  return () => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener(TV_ON, onOn);
    window.removeEventListener(TV_OFF, onOff);
    window.clearTimeout(forgotten);
    shown?.end();
  };
};
