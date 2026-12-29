import type { MotionZone } from "../../shared/cameras/cameras";

import { tagOf } from "./recorder";

// Where in its picture a camera looks for movement: the recorder keeps it as rows of a grid, each a few hex signs with a
// bit for every cell. Android has the same in CamAbout.java.

const ROWS = 18;
const COLUMNS = 22;
/** The uppermost ninth, two rows of the usual eighteen: there lies the far end of a street seen from a wall. */
const FAR = 9;

interface Grid {
  readonly full: string;
  readonly map: string;
  readonly rows: number;
}

const gridOf = (xml: string): Grid | undefined => {
  const map = tagOf(xml, "gridMap").toLowerCase();
  const rows = Number(tagOf(xml, "rowGranularity")) || ROWS;
  const columns = Number(tagOf(xml, "columnGranularity")) || COLUMNS;
  const wide = map.length / rows;
  if (!/^[0-9a-f]+$/.test(map) || wide !== Math.floor(wide)) {
    return undefined;
  }
  let full = "";
  for (let digit = 0; digit < wide; digit++) {
    const lit = Math.max(0, Math.min(4, columns - digit * 4));
    full += ((0xf << (4 - lit)) & 0xf).toString(16);
  }
  return { full, map, rows };
};

const mapFor = ({ full, rows }: Grid, zone: MotionZone) => {
  const far = zone === "street" ? Math.round(rows / FAR) : 0;
  return Array.from({ length: rows }, (_, row) => (row < far ? "0".repeat(full.length) : full)).join("");
};

/** What is chosen there now; "own" is a part he drew with another program, undefined a recorder without such a grid. */
export const zoneOf = (xml: string): MotionZone | "own" | undefined => {
  const grid = gridOf(xml);
  return grid && ((["street", "whole"] as const).find((zone) => mapFor(grid, zone) === grid.map) ?? "own");
};

/** The same settings with another part of the picture. */
export const withZone = (xml: string, zone: MotionZone) => {
  const grid = gridOf(xml);
  return grid
    ? xml.replace(
        /(<gridMap>\s*)[0-9a-f]+(\s*<\/gridMap>)/i,
        (_, open: string, close: string) => open + mapFor(grid, zone) + close,
      )
    : xml;
};
