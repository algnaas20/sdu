import type { CameraPlace } from "../../shared/cameras/cameras";

export type Arrow = "down" | "left" | "right" | "up";

export interface Stop {
  readonly key: string;
  readonly left: number;
  readonly right: number;
}

const middle = (stop: Stop) => (stop.left + stop.right) / 2;
const nearest = (stops: readonly Stop[], to: number) =>
  stops.reduce<Stop | undefined>(
    (best, stop) => (!best || Math.abs(middle(stop) - to) < Math.abs(middle(best) - to) ? stop : best),
    undefined,
  )?.key;

/**
 * Where an arrow leads when it starts or ends on the cameras of Home; undefined where they have no say. They stand
 * either in the sky, level with the weather and the prayer card, or under the prayer card, level with the matches.
 */
export const cameraStep = ({
  arrow,
  selected,
  cameras,
  place,
  prayer,
  weather,
  matches,
  dock,
}: {
  arrow: Arrow;
  /** On Home now, in any order. */
  cameras: readonly Stop[];
  dock: readonly Stop[];
  matches: readonly string[];
  place: CameraPlace;
  prayer: string | undefined;
  selected: string;
  weather: string | undefined;
}): string | undefined => {
  if (!cameras.length) {
    return undefined;
  }
  const row = [...cameras].sort((a, b) => a.left - b.left);
  const first = row[0].key;
  const last = row[row.length - 1].key;
  const sky = place === "sky";
  const at = row.findIndex((stop) => stop.key === selected);
  const rightward = weather && sky ? weather : (matches[0] ?? weather);
  if (at >= 0) {
    switch (arrow) {
      case "left":
        return row[at - 1]?.key ?? (sky ? prayer : undefined) ?? selected;
      case "right":
        return row[at + 1]?.key ?? rightward ?? selected;
      case "up":
        return sky ? "gear" : (prayer ?? "gear");
      default:
        return (sky ? matches[0] : undefined) ?? nearest(dock, middle(row[at])) ?? selected;
    }
  }
  if (selected === prayer) {
    return (sky && arrow === "right") || (!sky && arrow === "down") ? first : undefined;
  }
  if (selected === weather) {
    const left = sky ? last : prayer;
    return arrow === "left" ? left : undefined;
  }
  if (matches.includes(selected)) {
    return arrow === "left" ? last : undefined;
  }
  const from = dock.find((stop) => stop.key === selected);
  // From the apps up to what lies right above them.
  return from && !sky && arrow === "up" && middle(from) <= row[row.length - 1].right + 40
    ? nearest(row, middle(from))
    : undefined;
};
