/**
 * The remote on the sheet of a card: along what can be pressed, from the way out to the settings at its foot. False when
 * the key is not one of these.
 */
export const stepCard = (key: string, rightToLeft: boolean): boolean => {
  const all = Array.from(document.querySelectorAll<HTMLElement>("[role=dialog] [data-card-stop]"));
  // The way out comes first, wherever it stands: OK, OK opens a card and closes it again.
  const stops = [...all.filter((stop) => stop.dataset.cardStop === "out"), ...all.filter((stop) => stop.dataset.cardStop !== "out")];
  const at = stops.indexOf(document.activeElement as HTMLElement);
  if (key === "Enter") {
    stops[Math.max(0, at)]?.click();
    return stops.length > 0;
  }
  const onward = key === "ArrowDown" || key === (rightToLeft ? "ArrowLeft" : "ArrowRight");
  const back = key === "ArrowUp" || key === (rightToLeft ? "ArrowRight" : "ArrowLeft");
  if (!onward && !back) {
    return false;
  }
  // Up leaves the row of settings at once.
  const to = key === "ArrowUp" ? 0 : Math.max(0, Math.min(stops.length - 1, at + (onward ? 1 : -1)));
  stops[to]?.focus({ preventScroll: true });
  return true;
};
