/**
 * Where the idle card has already been. Wandering at random still favours the middle of the screen, so the card keeps a
 * coarse map of the light each part of the panel has had, and every new place is picked where that is least.
 */
export const WEAR_COLUMNS = 24;
export const WEAR_ROWS = 14;
const KEY = "sdu.idle.wear.v1";

export type WearMap = number[];
export interface WearBox {
  readonly height: number;
  readonly width: number;
  readonly x: number;
  readonly y: number;
}

const cells = (box: WearBox, screen: { height: number; width: number }, visit: (index: number) => void) => {
  const wide = screen.width / WEAR_COLUMNS;
  const high = screen.height / WEAR_ROWS;
  for (let row = 0; row < WEAR_ROWS; row++) {
    const y = (row + 0.5) * high;
    for (let column = 0; column < WEAR_COLUMNS; column++) {
      const x = (column + 0.5) * wide;
      if (x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height) {
        visit(row * WEAR_COLUMNS + column);
      }
    }
  }
};

export const newWear = (): WearMap => Array.from({ length: WEAR_COLUMNS * WEAR_ROWS }, () => 0);

/* eslint-disable no-param-reassign -- the map is one long-lived array, added to several times a minute all night */
export const addWear = (
  wear: WearMap,
  box: WearBox,
  screen: { height: number; width: number },
  seconds: number,
): void => cells(box, screen, (index) => (wear[index] += seconds));
/* eslint-enable no-param-reassign */

/** The light the parts under this box have had; the most used of them counts as much as all together. */
export const wearUnder = (wear: WearMap, box: WearBox, screen: { height: number; width: number }) => {
  let sum = 0;
  let count = 0;
  let most = 0;
  cells(box, screen, (index) => {
    sum += wear[index];
    most = Math.max(most, wear[index]);
    count += 1;
  });
  return count ? sum / count + most : 0;
};

/** Kept from night to night, counted from the least used part so the numbers stay small. */
export const saveWear = (wear: WearMap) => {
  try {
    const least = Math.min(...wear);
    localStorage.setItem(KEY, JSON.stringify(wear.map((value) => Math.round(value - least))));
  } catch {
    // Without storage each night starts with an even map.
  }
};
export const readWear = (): WearMap => {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (Array.isArray(saved) && saved.length === WEAR_COLUMNS * WEAR_ROWS && saved.every(Number.isFinite)) {
      return saved as WearMap;
    }
  } catch {
    // A damaged entry is replaced by the next save.
  }
  return newWear();
};
