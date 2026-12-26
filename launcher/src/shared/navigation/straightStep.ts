export type Arrow = "down" | "left" | "right" | "up";

export interface Box {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

/** How much of the narrower one has to lie in the way of the other for the two to stand in one line. */
const SHARED = 0.3;
const TOUCHING_PX = 4;

const share = (from: Box, to: Box, upright: boolean) => {
  const [low, high] = upright ? (["left", "right"] as const) : (["top", "bottom"] as const);
  const common = Math.min(from[high], to[high]) - Math.max(from[low], to[low]);
  return common / Math.max(1, Math.min(from[high] - from[low], to[high] - to[low]));
};

/** From edge to edge, never less than nothing. */
const gap = (low: number, high: number) => Math.max(0, low - high);

/**
 * Where an arrow leads: to the nearest thing that stands straight in that direction, and nowhere when nothing does. With
 * `aside` what stands beside the line will do as well when going up or down, the nearest of it (from the apps up to the
 * cards). Sideways there is only the line.
 */
export const straightStep = (from: Box, boxes: readonly Box[], arrow: Arrow, aside: boolean): number | undefined => {
  const upright = arrow === "up" || arrow === "down";
  const ahead = (box: Box) => {
    switch (arrow) {
      case "up":
        return from.top - box.bottom;
      case "down":
        return box.top - from.bottom;
      case "left":
        return from.left - box.right;
      default:
        return box.left - from.right;
    }
  };
  const middles = (box: Box) =>
    upright
      ? Math.abs(box.left + box.right - from.left - from.right) / 2
      : Math.abs(box.top + box.bottom - from.top - from.bottom) / 2;
  const beside = (box: Box) =>
    upright
      ? gap(box.left, from.right) + gap(from.left, box.right)
      : gap(box.top, from.bottom) + gap(from.top, box.bottom);
  const nearest = (allowed: (box: Box) => boolean, cost: (box: Box) => number) => {
    let best: number | undefined;
    let least = Infinity;
    boxes.forEach((box, index) => {
      // A mark or a lit edge may reach a little over its neighbour.
      if (ahead(box) < -TOUCHING_PX || !allowed(box)) {
        return;
      }
      const now = cost(box);
      if (now < least) {
        least = now;
        best = index;
      }
    });
    return best;
  };
  return (
    // As far, the one that stands more in the middle of the line.
    nearest((box) => share(from, box, upright) >= SHARED, (box) => Math.max(0, ahead(box)) + middles(box) * 0.25) ??
    (aside && upright ? nearest(() => true, (box) => Math.max(0, ahead(box)) + beside(box) * 2 + middles(box) * 0.1) : undefined)
  );
};
