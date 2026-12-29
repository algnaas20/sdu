import { type Place, restingPlace } from "../navigation/restingPlace";

import styles from "./FocusMark.module.css";

type Pace = "far" | "grow" | "scroll" | "step" | "still";

/** What the mark stands on. */
interface Stand {
  readonly control: HTMLElement;
  readonly gap: number;
  /** Where the box of the drop lay: it may move and leave its controls where they are. */
  readonly ground: Place | undefined;
  readonly panel: Element | null;
  readonly place: Place;
  /** The drop alone marks it. */
  readonly quiet: boolean;
  /** How far the rows of Home were moved when it last stood on them. */
  readonly slid: number;
}

/** It has set out for another place. */
export interface FocusMove {
  /** The middle of that place, in pixels from the left. */
  readonly x: number;
}

const STROKE = 3;
/**
 * How long an edge is before it is stretched (FocusMark.module.css). Not one pixel: a screen of 1280 rounds that up by half,
 * and every edge became half as long again.
 */
const EDGE = 48;
/** Cards and buttons wear the mark a little outside; what lies in a list or in Settings wears it on its own edge. */
const GAP = 5;
/** Focus stands on nothing for a moment while a panel closes; the mark waits this long before it goes out. */
const GRACE_MS = 200;
/** The rows of Home take longer than a step of the mark. */
const STEP_MS = 250;
const FADE_MS = 200;
/** One more look after every move: a picture, a font or a late answer may have shifted what the mark stands on. */
const SETTLE_MS = 900;
/** A way this long takes the time of one step; a longer one takes more, up to FAR times as long. */
const STEP_PX = 240;
const FAR_PX = 1200;
const FAR = 1.8;
/** The drop is about half way: the writing it covers turns dark, the writing it leaves light again. */
const HALF_WAY = 0.35;
/** What shows, hides or moves a control without moving the focus. */
const WATCHED = [
  "aria-activedescendant",
  "aria-hidden",
  "data-dressed",
  "data-focused",
  "data-resting",
  "hidden",
] as const;
const PANELS = '[role="dialog"], [data-settings-drawer="overlay"]';

const isVisible = (node: HTMLElement) =>
  !node.closest('[aria-hidden="true"]') && getComputedStyle(node).visibility === "visible";

/** What the remote stands on: the option a menu points at, or the control that holds the browser's focus. */
const controlOf = (document: Document) => {
  const active = document.activeElement as HTMLElement | null;
  if (!active || active === document.body || active === document.documentElement) {
    // The browser gives no focus to what is still hidden, as Home is while it starts, and takes it back from what was
    // covered: the launcher itself knows where it stands. Behind an open sheet that is not where he is.
    return document.querySelector('[role="dialog"]:not([data-closing])')
      ? undefined
      : Array.from(document.querySelectorAll<HTMLElement>('[data-focused="true"]')).find(isVisible);
  }
  // A page that says itself where the remote stands (the cameras).
  if (active.hasAttribute("data-no-mark")) {
    return undefined;
  }
  const option = active.getAttribute("aria-activedescendant");
  return (option && document.getElementById(option)) || active.closest<HTMLElement>("[data-key]") || active;
};

/** An app on Home is marked around its icon; its name stays outside. */
const faceOf = (control: HTMLElement) =>
  (control.closest("[data-home]") &&
    control.querySelector<HTMLElement>("[data-pinned-logo], [data-app-artwork-kind]")) ||
  control;

const widen = ({ left, top, width, height }: Place, by: number): Place => ({
  left: left - by,
  top: top - by,
  width: Math.max(1, width + 2 * by),
  height: Math.max(1, height + 2 * by),
});

const radiusOf = (node: HTMLElement) => {
  const value = getComputedStyle(node).borderTopLeftRadius;
  const radius = ((parseFloat(value) || 0) * (value.endsWith("%") ? node.offsetWidth : 100)) / 100;
  return Math.min(radius, node.offsetWidth / 2, node.offsetHeight / 2);
};

const wayBetween = (from: Place, to: Place) =>
  Math.max(
    Math.hypot(to.left - from.left, to.top - from.top),
    Math.hypot(to.left + to.width - from.left - from.width, to.top + to.height - from.top - from.height),
  );

/**
 * One mark for the whole launcher: it stands on whatever holds the focus and travels from there to the next place, out
 * of a card into the header, into a panel and back, so that the eye never has to look for it. It follows the browser's
 * focus by itself; nothing registers with it.
 *
 * A box with `data-focus-ground` can hold one `data-focus-drop`: a filled surface under its controls that goes along.
 * Where the drop alone is mark enough (`data-focus-ground="drop"`), the line around it goes out on arrival.
 */
export const startFocusMark = (document: Document, onMove?: (move: FocusMove) => void) => {
  const window = document.defaultView;
  if (!window) {
    return () => undefined;
  }
  const mark = document.createElement("div");
  mark.className = styles.mark;
  mark.setAttribute("aria-hidden", "true");
  mark.setAttribute("data-focus-mark", "");
  const piece = (kind: string, side: string) => {
    const node = document.createElement("i");
    node.className = kind;
    node.setAttribute("data-focus-piece", "");
    node.setAttribute("data-side", side);
    mark.append(node);
    return node;
  };
  mark.style.setProperty("--mark-edge", EDGE + "px");
  const [above, below, before, after] = ["top", "bottom", "left", "right"].map((side) => piece(styles.edge, side));
  const [first, second, third, last] = ["top left", "top right", "bottom left", "bottom right"].map((side) =>
    piece(styles.corner, side),
  );
  document.body.append(mark);

  let frame = 0;
  let lost = 0;
  let settling = 0;
  let scrolled = false;
  let shown = false;
  let standing: Stand | undefined;
  let drop: HTMLElement | undefined;
  let slide: Animation | undefined;
  let bend = 0;
  /** When the line beside the drop has faded. */
  let unseenAt = 0;

  const put = (node: HTMLElement, x: number, y: number, alongX = 1, alongY = 1) => {
    node.style.setProperty("transform", `translate3d(${x}px,${y}px,0) scale(${alongX},${alongY})`);
  };
  const draw = ({ left, top, width, height }: Place) => {
    const right = left + width;
    const bottom = top + height;
    // Each edge reaches a pixel into the corners, or a seam shows between them.
    const across = Math.max(0, width - 2 * bend + 2);
    const down = Math.max(0, height - 2 * bend + 2);
    put(above, left + bend - 1, top, across / EDGE, 1);
    put(below, left + bend - 1, bottom - STROKE, across / EDGE, 1);
    put(before, left, top + bend - 1, 1, down / EDGE);
    put(after, right - STROKE, top + bend - 1, 1, down / EDGE);
    put(first, left, top);
    put(second, right, top);
    put(third, left, bottom);
    put(last, right, bottom);
  };
  /** The line as he sees it now, on its way or at rest. */
  const seen = (): Place => {
    const start = first.getBoundingClientRect();
    const end = last.getBoundingClientRect();
    return { left: start.left, top: start.top, width: end.right - start.left, height: end.bottom - start.top };
  };
  /** How long the way takes and how it is walked; the numbers are in FocusMark.module.css. */
  const walk = (pace: Pace, way: number, leg: number) => {
    const far = Math.min(FAR, 1 + Math.max(0, (way - STEP_PX) / (FAR_PX - STEP_PX)) * (FAR - 1));
    mark.style.setProperty("--mark-far", far.toFixed(2));
    if (pace === "scroll" && leg > 0) {
      mark.style.setProperty("--mark-leg", Math.round(leg) + "ms");
    }
    mark.setAttribute("data-pace", pace);
    const { transitionDuration, transitionTimingFunction } = getComputedStyle(first);
    return { duration: parseFloat(transitionDuration) * 1000 || 0, easing: transitionTimingFunction };
  };
  const go = (to: Place, radius: number, pace: Pace, from: Place | undefined) => {
    const next = Math.floor(Math.max(STROKE, Math.min(radius, to.width / 2, to.height / 2)));
    if (next !== bend) {
      bend = next;
      mark.style.setProperty("--mark-radius", bend + "px");
      if (from) {
        // The new corners first, where it still stands: bent on the way, the line would come apart at them.
        mark.setAttribute("data-pace", "still");
        draw(from);
        getComputedStyle(first).getPropertyValue("transform");
      }
    }
    mark.setAttribute("data-pace", pace);
    draw(to);
  };
  const leaveGround = () => {
    slide?.cancel();
    slide = undefined;
    drop?.removeAttribute("data-on");
    drop = undefined;
  };
  const fill = (
    ground: HTMLElement | null,
    base: Place | undefined,
    place: Place,
    radius: number,
    line: Place | undefined,
    timing: { duration: number; easing: string },
  ) => {
    const next = ground?.querySelector<HTMLElement>("[data-focus-drop]") ?? undefined;
    // Its own way goes on from where it is; new here, it comes out of the line.
    const from = line && drop && next === drop ? drop.getBoundingClientRect() : line;
    if (next !== drop) {
      leaveGround();
      drop = next;
    }
    if (!ground || !base || !next) {
      return;
    }
    const x = place.left - base.left - ground.clientLeft + ground.scrollLeft;
    const y = place.top - base.top - ground.clientTop + ground.scrollTop;
    slide?.cancel();
    slide = undefined;
    next.style.width = place.width + "px";
    next.style.height = place.height + "px";
    next.style.setProperty("--drop-radius", radius + "px");
    const rest = `translate3d(${x}px,${y}px,0)`;
    next.style.transform = rest;
    next.setAttribute("data-on", "");
    if (!from || typeof next.animate !== "function") {
      return;
    }
    slide = next.animate(
      [
        {
          transform:
            `translate3d(${x + from.left - place.left}px,${y + from.top - place.top}px,0) ` +
            `scale(${from.width / place.width},${from.height / place.height})`,
        },
        { transform: rest + " scale(1,1)" },
      ],
      timing,
    );
  };
  const ink = (control: HTMLElement, dark: boolean, after: number) =>
    window.setTimeout(() => {
      if (!dark) {
        control.removeAttribute("data-inked");
      } else if (standing?.control === control) {
        control.setAttribute("data-inked", "");
      }
    }, after);

  const target = () => {
    const control = controlOf(document);
    if (!control || !isVisible(control)) {
      return undefined;
    }
    const face = faceOf(control);
    return face.offsetWidth ? { control, face } : undefined;
  };
  const goOut = () => {
    if (!shown || lost) {
      return;
    }
    lost = window.setTimeout(() => {
      lost = 0;
      // Left for an app: it stands where it stood when he comes back.
      if (document.hidden) {
        return;
      }
      if (target()) {
        // A panel that took its time has the focus by now.
        schedule();
        return;
      }
      standing?.control.removeAttribute("data-inked");
      shown = false;
      standing = undefined;
      mark.removeAttribute("data-on");
      leaveGround();
    }, GRACE_MS);
  };
  const look = () => {
    frame = 0;
    const byScroll = scrolled;
    scrolled = false;
    const found = target();
    if (!found) {
      goOut();
      return;
    }
    const { control, face } = found;
    window.clearTimeout(lost);
    lost = 0;
    watch(face);
    const { place, slid: moved } = restingPlace(face);
    const radius = radiusOf(face);
    const old = standing;
    const rows = control.closest<HTMLElement>("[data-home-content]");
    const slid = rows ? moved : (old?.slid ?? 0);
    const now = window.performance.now();
    const leg = Number(rows?.dataset.leg ?? 0) - now;
    const way = old ? wayBetween(old.place, place) : 0;
    const ground = control.closest<HTMLElement>("[data-focus-ground]");
    const base = ground ? restingPlace(ground).place : undefined;
    if (old && shown && !way && old.control === control && !(base && old.ground && wayBetween(base, old.ground))) {
      return;
    }
    const panel = control.closest(PANELS);
    const gap = ground || control.closest("[data-settings-drawer], [data-card-settings]") ? 0 : GAP;
    let pace: Pace = way > STEP_PX * 2 ? "far" : "step";
    if (!old || !shown || (byScroll && old.control === control)) {
      pace = "still";
    } else if (panel && panel !== old.panel) {
      pace = "grow";
    } else if (slid !== old.slid || leg > STEP_MS) {
      // Also when he presses on while the rows are still on their way: it would wait in an empty place.
      pace = "scroll";
    }
    const quiet = ground?.dataset.focusGround === "drop";
    const from = pace === "still" ? undefined : seen();
    const timing = walk(pace, way, leg);
    // Once it has faded beside the drop, the line need not walk.
    go(widen(place, gap), radius + gap, quiet && old?.quiet && now > unseenAt ? "still" : pace, from);
    if (quiet && !old?.quiet) {
      unseenAt = now + timing.duration + FADE_MS;
    }
    // A panel that grows brings its own light with it.
    const line = way && from && pace !== "grow" ? widen(from, -(old?.gap ?? 0)) : undefined;
    fill(ground, base, place, radius, line, timing);
    standing = { control, gap, ground: base, panel, place, quiet, slid };
    if (old?.quiet && old.control !== control) {
      ink(old.control, false, quiet ? timing.duration * HALF_WAY : 0);
    }
    if (quiet) {
      ink(control, true, pace === "grow" ? 0 : timing.duration * HALF_WAY);
    }
    shown = true;
    mark.setAttribute("data-on", quiet ? "quiet" : "");
    if (old && old.control !== control) {
      onMove?.({ x: place.left + place.width / 2 });
    }
    window.clearTimeout(settling);
    settling = window.setTimeout(schedule, SETTLE_MS);
  };
  // In the frame that shows the change: focus is given before the rows, the scroll and the texts are all in place.
  const schedule = () => {
    if (!frame) {
      frame = window.requestAnimationFrame(look);
    }
  };

  // eslint-disable-next-line compat/compat -- Chromium 63 has none: there the mutations and the look after a move do.
  const sizes = typeof ResizeObserver === "function" ? new ResizeObserver(schedule) : undefined;
  let watched: HTMLElement[] = [];
  const watch = (face: HTMLElement) => {
    if (!sizes || watched[0] === face) {
      return;
    }
    const chain: HTMLElement[] = [];
    for (let node: HTMLElement | null = face; node && node !== document.body; node = node.parentElement) {
      chain.push(node);
    }
    watched.filter((node) => !chain.includes(node)).forEach((node) => sizes.unobserve(node));
    chain.filter((node) => !watched.includes(node)).forEach((node) => sizes.observe(node));
    watched = chain;
  };
  const mutations = new MutationObserver(schedule);
  mutations.observe(document.body, { subtree: true, childList: true, attributeFilter: [...WATCHED] });
  const body = new MutationObserver(schedule);
  body.observe(document.body, { attributeFilter: ["class"] });
  const follow = () => {
    scrolled = true;
    schedule();
  };
  document.addEventListener("focusin", schedule);
  document.addEventListener("animationend", schedule, true);
  document.addEventListener("scroll", follow, true);
  document.addEventListener("visibilitychange", schedule);
  document.fonts?.addEventListener("loadingdone", schedule);
  window.addEventListener("resize", schedule);
  schedule();
  return () => {
    window.cancelAnimationFrame(frame);
    window.clearTimeout(lost);
    window.clearTimeout(settling);
    sizes?.disconnect();
    mutations.disconnect();
    body.disconnect();
    document.removeEventListener("focusin", schedule);
    document.removeEventListener("animationend", schedule, true);
    document.removeEventListener("scroll", follow, true);
    document.removeEventListener("visibilitychange", schedule);
    document.fonts?.removeEventListener("loadingdone", schedule);
    window.removeEventListener("resize", schedule);
    leaveGround();
    mark.remove();
  };
};
