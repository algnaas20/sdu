/**
 * What the remote's keys sound like: one short soft touch, chosen by the owner out of twelve by ear (D-077). It starts
 * within a few milliseconds without a click, is one stroke and never two, and is gone after a twentieth of a second,
 * quicker than the TV's own. Worked out once, no sound files.
 */
export const SOUND_NAMES = ["move", "press", "back"] as const;
/** A step of the focus mark, OK, and out of something. */
export type SoundName = (typeof SOUND_NAMES)[number];

interface Touch {
  /** Seconds until it is fully there: long enough not to click. */
  readonly attack: number;
  readonly peak: number;
  /** Pitch, loudness, and the seconds until it has faded to a third. */
  readonly tones: readonly (readonly [pitch: number, level: number, fade: number])[];
  /** Everything sharper than this is taken off. */
  readonly top: number;
}

// G, the octave under it that makes it felt, and a breath of the one above; OK a third higher, back a fourth lower.
const TOUCHES: Record<SoundName, Touch> = {
  move: {
    attack: 0.006,
    peak: 0.135,
    top: 1800,
    tones: [
      [392, 1, 0.017],
      [196, 0.35, 0.014],
      [784, 0.1, 0.008],
    ],
  },
  press: {
    attack: 0.006,
    peak: 0.16,
    top: 1800,
    tones: [
      [494, 1, 0.024],
      [247, 0.45, 0.02],
      [988, 0.1, 0.01],
    ],
  },
  back: {
    attack: 0.007,
    peak: 0.16,
    top: 1600,
    tones: [
      [294, 1, 0.024],
      [147, 0.4, 0.02],
      [588, 0.14, 0.01],
    ],
  },
};
const SECONDS = 0.16;
const TAIL_SECONDS = 0.01;

export const drawSound = (name: SoundName, rate: number): Float32Array => {
  const { attack, peak, tones, top } = TOUCHES[name];
  const samples = new Float32Array(Math.round(SECONDS * rate));
  tones.forEach(([pitch, level, fade]) => {
    // A pointer turned and shortened a little at every step: a fading sine without a single sine in the loop, since the
    // TV draws this on the thread that moves the launcher.
    const turn = (2 * Math.PI * pitch) / rate;
    const shrink = Math.exp(-1 / (fade * rate));
    const [cos, sin] = [Math.cos(turn) * shrink, Math.sin(turn) * shrink];
    let [x, y] = [level, 0];
    for (let index = 0; index < samples.length; index++) {
      samples[index] += y;
      [x, y] = [x * cos - y * sin, x * sin + y * cos];
    }
  });
  const rising = Math.min(samples.length, Math.round(attack * rate));
  for (let index = 0; index < rising; index++) {
    samples[index] *= 0.5 - 0.5 * Math.cos((Math.PI * index) / rising);
  }
  const keep = 1 - Math.exp((-2 * Math.PI * top) / rate);
  for (let pass = 0; pass < 2; pass++) {
    let dull = 0;
    for (let index = 0; index < samples.length; index++) {
      dull += keep * (samples[index] - dull);
      samples[index] = dull;
    }
  }
  const loudest = samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  // Out to nothing: a tail that is cut off clicks.
  const tail = Math.round(TAIL_SECONDS * rate);
  return samples.map((value, index) => ((value * peak) / loudest) * Math.min(1, (samples.length - 1 - index) / tail));
};
