import { type RefObject } from "preact";
import { useEffect } from "preact/hooks";

/** The card never rests (owner: «السكون تتحرك دايم»): it drifts slowly, at this speed, from place to place. */
export const IDLE_SPEED_PX_PER_S = 14;
/** Each new place is at least this far from the last, so no pixel keeps the same light for long. */
export const IDLE_MIN_STEP = 260;
const EDGE = 36;

export type Point = { x: number; y: number };

/**
 * Picks a random offset (from the centre) that keeps the card on screen and at least `minStep` away from
 * `from`. `random` is injectable for tests.
 */
export const pickIdlePlace = (
  from: Point,
  room: Point,
  random: () => number = Math.random,
  minStep = IDLE_MIN_STEP,
): Point => {
  let best: Point = from;
  let bestDistance = -1;
  for (let attempt = 0; attempt < 12; attempt++) {
    const next = { x: Math.round((random() * 2 - 1) * room.x), y: Math.round((random() * 2 - 1) * room.y) };
    const distance = Math.hypot(next.x - from.x, next.y - from.y);
    if (distance >= minStep) {
      return next;
    }
    if (distance > bestDistance) {
      best = next;
      bestDistance = distance;
    }
  }
  return best;
};

/** Length of one drift from `from` to `to` at the idle speed (at least one second). */
export const idleDriftMs = (from: Point, to: Point) =>
  Math.max(1000, Math.round((Math.hypot(to.x - from.x, to.y - from.y) / IDLE_SPEED_PX_PER_S) * 1000));

/**
 * OLED care: the idle card drifts without stopping to one random place after another, for as long as it is
 * shown. Only the card's own layer moves (WAAPI transform); nothing repaints.
 */
export const useIdleDrift = (card: RefObject<HTMLElement>) => {
  useEffect(() => {
    const element = card.current;
    if (!element || typeof element.animate !== "function") {
      return;
    }
    const room = (): Point => ({
      x: Math.max(0, (window.innerWidth - element.offsetWidth) / 2 - EDGE),
      y: Math.max(0, (window.innerHeight - element.offsetHeight) / 2 - EDGE),
    });
    const place = (point: Point) => `translate(${point.x}px, ${point.y}px)`;
    let at = pickIdlePlace({ x: 0, y: 0 }, room(), Math.random, 0);
    let motion: Animation | undefined;
    let stopped = false;
    const drift = () => {
      if (stopped) {
        return;
      }
      const next = pickIdlePlace(at, room());
      motion?.cancel();
      motion = element.animate([{ transform: place(at) }, { transform: place(next) }], {
        duration: idleDriftMs(at, next),
        easing: "linear",
        fill: "forwards",
      });
      at = next;
      motion.onfinish = drift;
    };
    drift();
    return () => {
      stopped = true;
      motion?.cancel();
    };
  }, [card]);
};
