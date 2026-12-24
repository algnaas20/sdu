/** Moving over the match sheet with the remote: everything that can be pressed carries `data-stop`. */
export type Arrow = "ArrowDown" | "ArrowLeft" | "ArrowRight" | "ArrowUp";
export const OPPOSITE: Record<Arrow, Arrow> = {
  ArrowDown: "ArrowUp",
  ArrowLeft: "ArrowRight",
  ArrowRight: "ArrowLeft",
  ArrowUp: "ArrowDown",
};
export interface Box {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

/** How much of the narrower box has to lie in the way of the other for the two to be on one line. */
const SHARED = 0.5;
const share = (from: Box, to: Box, upright: boolean) => {
  const [low, high] = upright ? (["left", "right"] as const) : (["top", "bottom"] as const);
  const common = Math.min(from[high], to[high]) - Math.max(from[low], to[low]);
  return common / Math.min(from[high] - from[low], to[high] - to[low]);
};

/**
 * Moving is a straight line: left and right stay on the row, up and down in the column, and the nearest one that way is
 * next. Up and down without anything in the column take the nearest row. Left and right leave their row only for
 * another list (`elsewhere`), at the place in it that is closest; inside one list they simply stop at its end.
 */
export const nextBox = (
  from: Box,
  boxes: readonly Box[],
  arrow: Arrow,
  elsewhere: (index: number) => boolean = () => false,
): number | undefined => {
  const upright = arrow === "ArrowUp" || arrow === "ArrowDown";
  const sign = arrow === "ArrowDown" || arrow === "ArrowRight" ? 1 : -1;
  const middle = (box: Box, along: boolean) =>
    along === upright ? (box.top + box.bottom) / 2 : (box.left + box.right) / 2;
  const nearest = (allowed: (box: Box, index: number) => boolean, aside: number) => {
    let best: number | undefined;
    let least = Infinity;
    boxes.forEach((box, index) => {
      const ahead = (middle(box, true) - middle(from, true)) * sign;
      if (ahead <= 4 || !allowed(box, index)) {
        return;
      }
      const cost = ahead + Math.abs(middle(box, false) - middle(from, false)) * aside;
      if (cost < least) {
        least = cost;
        best = index;
      }
    });
    return best;
  };
  return (
    nearest((box) => share(from, box, upright) >= SHARED, 0.1) ??
    nearest((_, index) => upright || elsewhere(index), upright ? 0.3 : 3)
  );
};

/** The list a stop belongs to: a panel of the page, the pitch, the bench. The tabs and the top belong to none. */
const listOf = (stop: Element) => stop.closest("[data-list], section");

/** True when the other stop is in a list that lies wholly on that side of this one's: a panel beside this panel. */
export const inListBeside = (from: Element, to: Element, arrow: Arrow) => {
  const own = listOf(from)?.getBoundingClientRect();
  const other = listOf(to)?.getBoundingClientRect();
  if (!own || !other) {
    return false;
  }
  return arrow === "ArrowLeft" ? other.right <= own.left + 1 : arrow === "ArrowRight" && other.left >= own.right - 1;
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
