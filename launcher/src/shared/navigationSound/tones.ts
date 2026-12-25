/**
 * What the remote's keys can sound like: four clean notes the owner chose by ear out of some thirty (D-082). Each starts
 * within a few milliseconds without a click, is one stroke and never two, and is gone after a twentieth of a second,
 * quicker than the TV's own. Worked out once, no sound files.
 */
export const SOUND_KINDS = ["pearl", "harp", "crystal", "star"] as const;
export type SoundKind = (typeof SOUND_KINDS)[number];
export const SOUND_CHOICES = [...SOUND_KINDS, "off"] as const;
export type SoundChoice = (typeof SOUND_CHOICES)[number];

interface Voice {
  /** Seconds until it is fully there: long enough not to click. */
  readonly attack: number;
  /** The loudest point, far under a film's: it accompanies, it does not call. All four seem equally loud. */
  readonly peak: number;
  /** The note begins at this part of its pitch and settles within so many seconds. */
  readonly slip?: { readonly from: number; readonly within: number };
  /** Pitch, loudness, and the seconds until it has faded to a third. */
  readonly tones: readonly (readonly [pitch: number, level: number, fade: number])[];
  /** Everything sharper than this is taken off. */
  readonly top: number;
}

const VOICES: Record<SoundKind, Voice> = {
  // A small bright note that slips up into its place, like a drop.
  pearl: {
    attack: 0.0035,
    peak: 0.1,
    slip: { from: 0.82, within: 0.006 },
    top: 5600,
    tones: [
      [659, 1, 0.015],
      [1318, 0.36, 0.01],
      [2637, 0.14, 0.005],
    ],
  },
  // A light string, its harmonics gone before the note.
  harp: {
    attack: 0.003,
    peak: 0.105,
    top: 7500,
    tones: [
      [784, 1, 0.016],
      [1568, 0.6, 0.01],
      [2352, 0.34, 0.007],
      [3136, 0.14, 0.004],
    ],
  },
  // The note and its twelfth, nothing between.
  crystal: {
    attack: 0.004,
    peak: 0.09,
    top: 6000,
    tones: [
      [523, 1, 0.018],
      [1569, 0.5, 0.01],
      [3138, 0.1, 0.004],
    ],
  },
  // High and small, the lightest of all.
  star: {
    attack: 0.004,
    peak: 0.095,
    top: 5000,
    tones: [
      [880, 1, 0.013],
      [1760, 0.24, 0.008],
      [440, 0.18, 0.01],
    ],
  },
};
const SECONDS = 0.16;
const TAIL_SECONDS = 0.01;

export const drawSound = (kind: SoundKind, rate: number): Float32Array => {
  const { attack, peak, slip, tones, top } = VOICES[kind];
  const samples = new Float32Array(Math.round(SECONDS * rate));
  const turn = (2 * Math.PI) / rate;
  tones.forEach(([pitch, level, fade]) => {
    let angle = 0;
    // Beyond eight thirds nothing of it can be heard: the TV draws this on the thread that moves the launcher.
    const end = Math.min(samples.length, Math.round(fade * 8 * rate));
    for (let index = 0; index < end; index++) {
      const seconds = index / rate;
      samples[index] += level * Math.sin(angle) * Math.exp(-seconds / fade);
      angle += turn * pitch * (slip ? 1 + (slip.from - 1) * Math.exp(-seconds / slip.within) : 1);
    }
  });
  const rising = Math.min(samples.length, Math.round(attack * rate));
  for (let index = 0; index < rising; index++) {
    samples[index] *= 0.5 - 0.5 * Math.cos((Math.PI * index) / rising);
  }
  const keep = 1 - Math.exp(-turn * top);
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
