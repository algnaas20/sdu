import { glideScroll } from "../../../../shared/navigation/glideScroll";
import { restingPlace } from "../../../../shared/navigation/restingPlace";

/** Moving over the match sheet with the remote: everything on a page that can be pressed carries `data-stop`. */
export type Arrow = "ArrowDown" | "ArrowLeft" | "ArrowRight" | "ArrowUp";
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
const isUpright = (arrow: Arrow) => arrow === "ArrowUp" || arrow === "ArrowDown";

/**
 * Moving is a straight line: left and right stay on the row and stop at its end, up and down stay in the column, and
 * the nearest one that way is next. Up and down without anything in the column take the nearest row.
 */
export const nextBox = (from: Box, boxes: readonly Box[], arrow: Arrow): number | undefined => {
  const upright = isUpright(arrow);
  const sign = arrow === "ArrowDown" || arrow === "ArrowRight" ? 1 : -1;
  const middle = (box: Box, along: boolean) =>
    along === upright ? (box.top + box.bottom) / 2 : (box.left + box.right) / 2;
  const nearest = (allowed: (box: Box) => boolean, aside: number) => {
    let best: number | undefined;
    let least = Infinity;
    boxes.forEach((box, index) => {
      const ahead = (middle(box, true) - middle(from, true)) * sign;
      if (ahead <= 4 || !allowed(box)) {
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
  return nearest((box) => share(from, box, upright) >= SHARED, 0.1) ?? (upright ? nearest(() => true, 0.3) : undefined);
};

/** Where a stop lies when its list has stopped sliding: the next key does not wait for it. */
const boxOf = (stop: HTMLElement): Box => {
  const { left, top, width, height } = restingPlace(stop).place;
  return { left, top, right: left + width, bottom: top + height };
};

export const stopsIn = (root: Element) =>
  Array.from(root.querySelectorAll<HTMLElement>("[data-stop]")).filter((stop) => stop.offsetParent !== null);

const chosen = (page: Element) => page.querySelector<HTMLElement>("[data-choice][aria-selected=true]");

/** Where the remote lands on a page: the choice above it, else the line of his own team, else the first one. */
export const entryOf = (page: Element): HTMLElement | undefined => {
  const stops = stopsIn(page);
  return chosen(page) ?? stops.find((stop) => stop.dataset.own) ?? stops[0];
};

export const nextStop = (page: Element, from: HTMLElement, arrow: Arrow): HTMLElement | undefined => {
  const stops = stopsIn(page);
  const step = arrow === "ArrowDown" ? 1 : -1;
  const box = boxOf(from);
  const nearest = (among: readonly HTMLElement[]) => {
    const found = nextBox(box, among.map(boxOf), arrow);
    // The choices are entered at the one that is on, not at the one that happens to be nearest.
    return found === undefined || !among[found].dataset.choice || from.dataset.choice
      ? among[found ?? -1]
      : (chosen(page) ?? among[found]);
  };
  const list = from.closest("[data-scroll]");
  if (isUpright(arrow) && list) {
    // A list that scrolls is walked in its own order, whatever of it is in sight.
    const own = stops.filter((stop) => list.contains(stop));
    return own[own.indexOf(from) + step] ?? nearest(stops.filter((stop) => !list.contains(stop)));
  }
  if (isUpright(arrow) && from.dataset.line) {
    // The pitch goes line by line: no line is skipped because nobody in it stands right above.
    const line = stops.filter((stop) => stop.dataset.line === String(Number(from.dataset.line) + step));
    const away = (stop: HTMLElement) => {
      const other = boxOf(stop);
      return Math.abs(other.left + other.right - box.left - box.right);
    };
    if (line.length) {
      return line.reduce((best, stop) => (away(stop) < away(best) ? stop : best));
    }
  }
  return nearest(stops.filter((stop) => stop !== from));
};

/** Shows the whole stop inside its own list; the page around it never scrolls. */
export const reveal = (stop: HTMLElement) => {
  const list = stop.closest<HTMLElement>("[data-scroll]");
  if (!list) {
    return;
  }
  const box = boxOf(stop);
  const frame = boxOf(list);
  if (box.top < frame.top) {
    glideScroll(list, box.top - frame.top, list.firstElementChild);
  } else if (box.bottom > frame.bottom) {
    glideScroll(list, box.bottom - frame.bottom, list.firstElementChild);
  }
};

export const focusStop = (stop: HTMLElement) => {
  stop.focus({ preventScroll: true });
  reveal(stop);
};
