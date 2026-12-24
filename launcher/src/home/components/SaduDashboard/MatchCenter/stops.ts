/** Moving over the match sheet with the remote: everything that can be pressed carries `data-stop`. */
export type Arrow = "ArrowDown" | "ArrowLeft" | "ArrowRight" | "ArrowUp";
export interface Box {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

/** What lies straight ahead comes first, however far; only without it the nearest one to the side. */
const ASIDE = 3;
const NOT_AHEAD = 5000;

/** The nearest box that way; `undefined` when there is none. */
export const nextBox = (from: Box, boxes: readonly Box[], arrow: Arrow): number | undefined => {
  const upright = arrow === "ArrowUp" || arrow === "ArrowDown";
  const sign = arrow === "ArrowDown" || arrow === "ArrowRight" ? 1 : -1;
  const middle = (box: Box, along: boolean) =>
    along === upright ? (box.top + box.bottom) / 2 : (box.left + box.right) / 2;
  let best: number | undefined;
  let least = Infinity;
  boxes.forEach((box, index) => {
    const ahead = (middle(box, true) - middle(from, true)) * sign;
    if (ahead <= 4) {
      return;
    }
    // Boxes that overlap across the way count as straight ahead, however wide they are.
    const gap = upright
      ? Math.max(0, box.left - from.right, from.left - box.right)
      : Math.max(0, box.top - from.bottom, from.top - box.bottom);
    // A little out of line, as players on a pitch are, still counts as ahead.
    const breadth = (one: Box) => (upright ? one.right - one.left : one.bottom - one.top);
    const beside = gap > Math.min(breadth(box), breadth(from)) / 2;
    const cost =
      ahead + gap * ASIDE + (beside ? NOT_AHEAD : 0) + Math.abs(middle(box, false) - middle(from, false)) * 0.1;
    if (cost < least) {
      least = cost;
      best = index;
    }
  });
  return best;
};

export const stopsIn = (root: Element) =>
  Array.from(root.querySelectorAll<HTMLElement>("[data-stop]")).filter((stop) => stop.offsetParent !== null);

/** Shows the whole stop inside its own list; the page around it never scrolls. */
export const reveal = (stop: HTMLElement) => {
  const list = stop.closest<HTMLElement>("[data-scroll]");
  if (!list) {
    return;
  }
  const box = stop.getBoundingClientRect();
  const frame = list.getBoundingClientRect();
  if (box.top < frame.top) {
    list.scrollTop -= frame.top - box.top;
  } else if (box.bottom > frame.bottom) {
    list.scrollTop += box.bottom - frame.bottom;
  }
};

export const focusStop = (stop: HTMLElement) => {
  stop.focus({ preventScroll: true });
  reveal(stop);
};
