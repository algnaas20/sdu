/** What the remote's keys sound like: a drop of glass, a wooden bead, a dry tap. Worked out once, no sound files. */
export const SOUND_KINDS = ["glass", "wood", "tap"] as const;
export type SoundKind = (typeof SOUND_KINDS)[number];
/** A step of the focus mark, OK, into something, and out of it again. */
export const SOUND_NAMES = ["move", "press", "open", "back"] as const;
export type SoundName = (typeof SOUND_NAMES)[number];

interface Voice {
  /** The touch itself: a breath of noise at the start, and how much of its sharpness is taken off (0 to 1). */
  readonly knock: { readonly dull: number; readonly fade: number; readonly level: number };
  /** Ratio to the pitch, loudness, and the seconds until it has faded to a third. */
  readonly partials: readonly (readonly [ratio: number, level: number, fade: number])[];
  readonly pitch: number;
  /** A shorter sound seems softer than it is. */
  readonly raise: number;
}
interface Stroke {
  readonly at: number;
  readonly fade: number;
  readonly level: number;
  readonly pitch: number;
}

// The partials of the glass are those of a small bowl, the wood's those of a tuned bar; the low one under each is what
// makes a step felt and not only heard.
const VOICES: Record<SoundKind, Voice> = {
  glass: {
    pitch: 660,
    raise: 1,
    partials: [
      [0.5, 0.55, 0.026],
      [1, 1, 0.05],
      [2.32, 0.26, 0.032],
      [4.25, 0.07, 0.016],
    ],
    knock: { level: 0.2, fade: 0.0025, dull: 0.7 },
  },
  wood: {
    pitch: 440,
    raise: 1.2,
    partials: [
      [0.5, 0.4, 0.024],
      [1, 1, 0.032],
      [3.93, 0.2, 0.011],
    ],
    knock: { level: 0.3, fade: 0.0035, dull: 0.8 },
  },
  tap: {
    pitch: 300,
    raise: 1.7,
    partials: [
      [1, 1, 0.013],
      [2.1, 0.4, 0.008],
    ],
    knock: { level: 0.6, fade: 0.003, dull: 0.75 },
  },
};

// OK is the touch; when something opens, its answer follows a fifth higher. Out of it the two fall back in one.
const STROKES: Record<SoundName, readonly Stroke[]> = {
  move: [{ at: 0, pitch: 1, level: 1, fade: 1 }],
  press: [{ at: 0, pitch: 0.84, level: 1, fade: 1.3 }],
  open: [{ at: 0.04, pitch: 1.5, level: 1, fade: 2.2 }],
  back: [
    { at: 0, pitch: 1.335, level: 0.7, fade: 1 },
    { at: 0.055, pitch: 0.89, level: 1, fade: 1.6 },
  ],
};
/** The loudest point of each, far under a film's: they accompany, they do not call. */
const PEAKS: Record<SoundName, number> = { move: 0.13, press: 0.16, open: 0.16, back: 0.14 };

const ATTACK = 0.0012;
/** Six thirds: faded below anything that can be heard. */
const GONE = 6;

export const drawSound = (kind: SoundKind, name: SoundName, rate: number): Float32Array => {
  const { pitch, partials, knock, raise } = VOICES[kind];
  const strokes = STROKES[name];
  const longest = Math.max(...partials.map(([, , fade]) => fade));
  const seconds = Math.max(...strokes.map((stroke) => stroke.at + longest * stroke.fade * GONE));
  const samples = new Float32Array(Math.ceil(seconds * rate));
  const rise = (index: number) => Math.min(1, index / (ATTACK * rate));
  strokes.forEach((stroke) => {
    const start = Math.round(stroke.at * rate);
    partials.forEach(([ratio, level, partialFade]) => {
      // A pointer turned and shortened a little at every step: a fading sine without a single sine in the loop, since
      // the TV draws this on the thread that moves the launcher.
      const fade = partialFade * stroke.fade;
      const turn = (2 * Math.PI * pitch * stroke.pitch * ratio) / rate;
      const shrink = Math.exp(-1 / (fade * rate));
      const [cos, sin] = [Math.cos(turn) * shrink, Math.sin(turn) * shrink];
      let [x, y] = [level * stroke.level, 0];
      const end = Math.min(samples.length, start + Math.round(fade * GONE * rate));
      for (let index = start; index < end; index++) {
        samples[index] += y * rise(index - start);
        [x, y] = [x * cos - y * sin, x * sin + y * cos];
      }
    });
    // The same breath every time.
    let seed = 7;
    let breath = 0;
    for (let index = 0; index < knock.fade * GONE * rate; index++) {
      seed = (seed * 16807) % 2147483647;
      breath = knock.dull * breath + (1 - knock.dull) * (seed / 1073741823.5 - 1);
      samples[start + index] +=
        knock.level * 3 * breath * Math.exp(-index / rate / knock.fade) * rise(index) * stroke.level;
    }
  });
  const peak = samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  // Out to nothing: a tail that is cut off clicks.
  const tail = Math.round(0.01 * rate);
  return samples.map(
    (value, index) => ((value * PEAKS[name] * raise) / peak) * Math.min(1, (samples.length - 1 - index) / tail),
  );
};
