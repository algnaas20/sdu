/**
 * While something loads the sun begins as a screen: its eight teeth stand along the edges of one, with the dot in the middle,
 * and then turn over and fly to their places (the owner's wish, D-159 and D-161). Only the box around each tooth is moved.
 */
const UNITS = 332;

interface Place {
  /** Where the point looks in the sun, clockwise from above, further on than in the screen: all turn the same way. */
  readonly end: number;
  readonly height: number;
  /** Where the point looks in the screen. */
  readonly look: number;
  readonly width: number;
  /** The middle of the foot, from the middle of the sun. */
  readonly x: number;
  readonly y: number;
}
/** From the top clockwise, as the rays: a large tooth and a small one in turn. */
const SCREEN: readonly Place[] = [
  { x: 0, y: -108, look: 180, width: 125, height: 55, end: 360 },
  { x: 113, y: -108, look: 180, width: 97, height: 43, end: 405 },
  { x: 170, y: 0, look: 270, width: 175, height: 55, end: 450 },
  { x: 113, y: 108, look: 0, width: 97, height: 43, end: 135 },
  { x: 0, y: 108, look: 0, width: 125, height: 55, end: 180 },
  { x: -113, y: 108, look: 0, width: 97, height: 43, end: 225 },
  { x: -170, y: 0, look: 90, width: 175, height: 55, end: 270 },
  { x: -113, y: -108, look: 180, width: 97, height: 43, end: 315 },
];
/** A tooth of the sun: how far its foot is from the middle, and its size (Sun.module.css). */
const LARGE = { foot: 84, width: 74, height: 80 };
const SMALL = { foot: 68, width: 44, height: 48 };

const RISE_MS = 300;
const RISE_STEP_MS = 55;
const TURN_AT_MS = 1050;
const TURN_STEP_MS = 30;
const TURN_MS = 950;
const DOT_AT_MS = 480;
/** From here on the sun turns as it always does. */
export const SUN_AT_MS = TURN_AT_MS + 7 * TURN_STEP_MS + TURN_MS;
/** A wait nobody notices needs no sign (sun-late in Sun.module.css). */
const LATE_MS = 450;
const FRAMES = 72;

const share = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (part: number) => (part < 0.5 ? 4 * part ** 3 : 1 - (2 - 2 * part) ** 3 / 2);
/** Goes a little beyond its size and back. */
const spring = (part: number) => 1 + 2.4 * (part - 1) ** 3 + 1.4 * (part - 1) ** 2;
const mix = (from: number, to: number, part: number) => from + (to - from) * part;

/** The transform of the box around one tooth, so long after the wait began; at the end it is its place in the sun. */
export const toothAt = (index: number, ms: number) => {
  const { end, height, look, width, x, y } = SCREEN[index];
  const own = index % 2 ? SMALL : LARGE;
  const rise = Math.max(0.01, spring(share((ms - index * RISE_STEP_MS) / RISE_MS)));
  const turn = smooth(share((ms - TURN_AT_MS - index * TURN_STEP_MS) / TURN_MS));
  const round = (end * Math.PI) / 180;
  const footX = mix(x, Math.sin(round) * own.foot, turn);
  const footY = mix(y, -Math.cos(round) * own.foot, turn);
  // They do not fly straight: half way each is a little further round.
  const bend = Math.sin(turn * Math.PI) * 0.5;
  const goesX = footX * Math.cos(bend) - footY * Math.sin(bend);
  const goesY = footX * Math.sin(bend) + footY * Math.cos(bend);
  const wide = mix((width / own.width) * mix(0.4, 1, rise), 1, turn);
  const tall = mix((height / own.height) * rise, 1, turn);
  return [
    `translate3d(${(goesX / UNITS).toFixed(4)}em, ${(goesY / UNITS).toFixed(4)}em, 0)`,
    `rotate(${mix(look, end, turn).toFixed(2)}deg)`,
    `scale(${wide.toFixed(4)}, ${tall.toFixed(4)})`,
    `translate3d(0, ${(own.foot / UNITS).toFixed(4)}em, 0)`,
  ].join(" ");
};

const dotAt = (ms: number) => {
  const turn = smooth(share((ms - TURN_AT_MS) / (TURN_MS + 7 * TURN_STEP_MS)));
  const size = Math.max(0.01, spring(share((ms - DOT_AT_MS) / RISE_MS))) * (1 + 0.22 * Math.sin(turn * Math.PI));
  return `rotate(${(turn * 360).toFixed(1)}deg) scale(${size.toFixed(3)})`;
};

/** Plays it once on a sun that waits; without animations it is a sun from the start. */
export const playScreenToSun = (sun: HTMLElement) => {
  const parts = Array.from(sun.children) as HTMLElement[];
  const times = Array.from({ length: FRAMES + 1 }, (_frame, index) => (SUN_AT_MS * index) / FRAMES);
  parts.forEach((part, index) => {
    const isDot = index === parts.length - 1;
    const shows = (ms: number) => (ms > (isDot ? DOT_AT_MS : index * RISE_STEP_MS) ? 1 : 0.01);
    part.animate?.(
      times.map((ms) => ({ opacity: shows(ms), transform: isDot ? dotAt(ms) : toothAt(index, ms) })),
      { delay: LATE_MS, duration: SUN_AT_MS, fill: "backwards" },
    );
  });
};
