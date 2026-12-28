import { type Arrow, straightStep } from "../../../shared/navigation/straightStep";

const ARROWS: Readonly<Partial<Record<string, Arrow>>> = {
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
};

/**
 * The remote on the sheet of a card: an arrow leads to what stands that way, OK presses it. The sheet opens on the way out,
 * so that OK, OK opens a card and closes it again. False when the key is none of these.
 */
export const stepCard = (key: string): boolean => {
  const stops = Array.from(document.querySelectorAll<HTMLElement>("[role=dialog] [data-card-stop]"));
  const from = stops.find((stop) => stop === document.activeElement) ?? stops.find((stop) => stop.dataset.cardStop === "out");
  if (key === "Enter") {
    from?.click();
    return from !== undefined;
  }
  const arrow = ARROWS[key];
  if (!arrow) {
    return false;
  }
  if (from) {
    const others = stops.filter((stop) => stop !== from);
    const to = straightStep(from.getBoundingClientRect(), others.map((stop) => stop.getBoundingClientRect()), arrow, true);
    (to === undefined ? from : others[to]).focus({ preventScroll: true });
  }
  return true;
};
