/**
 * The name «سمحان» and its mark, the Sadu sun, as they were drawn and chosen (the owner's decisions D-131 to D-133). The
 * seen is teeth of a Sadu band in three colours, up and down, the dot of the noon a rhombus with a small one in it, and
 * the letters between them one soft line. The sun is the same teeth around the same dot.
 *
 * One unit is a pixel of the drawing; `Name` counts 100 of them as its letter size.
 */
export const SAND = "#e9bd7c";
export const RED = "#c8452c";
export const ORANGE = "#e08443";
export const DOT = "#ff8a3d";
export const DOT_CORE = "#ffd08a";

/** The part of the drawing the name fills: the dot may jump over its upper edge. */
export const NAME_BOX = { left: 72, top: 178, width: 1310, height: 395 } as const;
/** The letters begin after the small TV and end where the seen begins. */
export const LETTERS_LEFT = 262;
export const LETTERS_WIDTH = 780;
/** «TV», small beside the noon and in the line of the letters (D-159). */
export const TV_BOX = { left: 72, top: 362, width: 166, height: 104 } as const;
export const TV_PATH = "M84 375H144M114 375V453M162 375L194 453L226 375";
export const TV_STROKE = 18;
export const LETTER_STROKE = 34;
export const LETTERS = [
  "M1018 399A54 54 0 0 1 964 453H650Q592 453 592 395V196",
  "M1018 399A54 54 0 0 0 910 399Q910 443 866 453",
  "M884 453C806 453 834 338 784 318C748 304 710 326 694 372",
  "M488 326V446A100 100 0 0 1 288 446V410",
] as const;

/** A tooth that points up, around its own middle. */
export const TOOTH_BOX = "-52 -64 104 128";
export const TOOTH_PATH = "M-43 55L0 -52.3L43 55Z";
export const TOOTH_STROKE = 18;

export interface Tooth {
  readonly colour: string;
  readonly down?: boolean;
  /** The middle of its foot across the drawing. */
  readonly x: number;
}
/** From the right, as the word is read. */
export const SEEN: readonly Tooth[] = [
  { x: 1324, colour: SAND },
  { x: 1269, colour: ORANGE, down: true },
  { x: 1214, colour: RED },
  { x: 1159, colour: SAND, down: true },
  { x: 1104, colour: ORANGE },
];
export const TOOTH = { foot: 470, height: 128, width: 104 } as const;
export const SMALL_TOOTH = { height: 64, top: 340, width: 58 } as const;

/** Where the dot can stand, from its own letter to the first tooth: in the noon, on the alef, the haa, the meem, the teeth. */
export const SEATS: readonly (readonly [x: number, y: number])[] = [
  [388, 360],
  [592, 112],
  [770, 226],
  [964, 254],
  [1104, 280],
  [1214, 280],
  [1324, 280],
];
export const DOT_SIZE = 103;

/** Around the dot of the sun: clockwise from the top, a large tooth and a small one in turn. */
export const RAYS: readonly string[] = [RED, ORANGE, SAND, ORANGE, RED, ORANGE, SAND, ORANGE];
