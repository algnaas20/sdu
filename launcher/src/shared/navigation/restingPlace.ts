export interface Place {
  readonly height: number;
  readonly left: number;
  readonly top: number;
  readonly width: number;
}

const SLID = /^translate3d\((-?[\d.]+)px, ?(-?[\d.]+)px/;

/** `clientLeft` alone would count the scroll bar as well, which stands on the left in Arabic. */
const borderOf = (node: HTMLElement, side: "Left" | "Top") =>
  node[`client${side}`] ? parseFloat(getComputedStyle(node)[`border${side}Width`]) || 0 : 0;

/**
 * Where something comes to rest on the screen: its place in the layout, however far a panel still has to grow, a list
 * to slide or a card to tilt. The rows of Home are moved by a transform for good: how far stands in their own style, the
 * animation only runs up to it. The layout counts in whole pixels, which the thin line of the focus mark needs anyway.
 */
export const restingPlace = (node: HTMLElement): { place: Place; slid: number } => {
  let left = 0;
  let top = 0;
  let slid = 0;
  let next: HTMLElement | null = node;
  for (let current: HTMLElement | null = node; current; current = current.parentElement) {
    if (current === next) {
      left += current.offsetLeft + (current === node ? 0 : borderOf(current, "Left"));
      top += current.offsetTop + (current === node ? 0 : borderOf(current, "Top"));
      next = current.offsetParent as HTMLElement | null;
    }
    if (current !== node) {
      left -= current.scrollLeft;
      top -= current.scrollTop;
    }
    const shift = SLID.exec(current.style.transform);
    if (shift) {
      left += Number(shift[1]);
      top += Number(shift[2]);
      slid += Number(shift[2]);
    }
  }
  return { place: { left, top, width: node.offsetWidth, height: node.offsetHeight }, slid };
};
