import { type RefObject } from "preact";
import { useEffect } from "preact/hooks";

/**
 * The card never rests (owner: «السكون تتحرك دايم»), one pixel at a time. It used to glide as a compositor animation:
 * 60 pictures a second all night, measured on his S90C at one and a half processor cores for the drawing alone.
 * A step of one pixel five times a second looks the same from the sofa and needs a twelfth of the pictures.
 */
export const IDLE_SPEED_PX_PER_S = 5;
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

/** One pixel further from `at` toward `to`; the end itself once it is closer than that. */
export const idleStep = (at: Point, to: Point): Point => {
  const distance = Math.hypot(to.x - at.x, to.y - at.y);
  return distance < 1.001 ? to : { x: at.x + (to.x - at.x) / distance, y: at.y + (to.y - at.y) / distance };
};

/** OLED care: the card wanders from one random place to the next for as long as it is shown. */
export const useIdleDrift = (card: RefObject<HTMLElement>) => {
  useEffect(() => {
    const element = card.current;
    if (!element) {
      return;
    }
    const room = (): Point => ({
      x: Math.max(0, (window.innerWidth - element.offsetWidth) / 2 - EDGE),
      y: Math.max(0, (window.innerHeight - element.offsetHeight) / 2 - EDGE),
    });
    let at = pickIdlePlace({ x: 0, y: 0 }, room(), Math.random, 0);
    let to = pickIdlePlace(at, room());
    const place = () => {
      element.style.transform = `translate3d(${Math.round(at.x)}px,${Math.round(at.y)}px,0)`;
    };
    place();
    const timer = window.setInterval(() => {
      if (document.hidden) {
        return;
      }
      at = idleStep(at, to);
      if (at.x === to.x && at.y === to.y) {
        to = pickIdlePlace(at, room());
      }
      place();
    }, 1000 / IDLE_SPEED_PX_PER_S);
    return () => window.clearInterval(timer);
  }, [card]);
};
