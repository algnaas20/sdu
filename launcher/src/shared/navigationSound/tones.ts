/**
 * What the remote's keys sound like: one short touch, the same for every key, chosen by the owner by ear (D-078, D-081).
 * It starts within a few milliseconds without a click, is one stroke and never two, and is gone after a twentieth of a
 * second, quicker than the TV's own. Worked out once, no sound files.
 */
const PITCH = 466;
/** Ratio to the pitch, loudness, and the seconds until it has faded to a third: under it what is felt, over it a breath. */
const TONES: readonly (readonly [ratio: number, level: number, fade: number])[] = [
  [1, 1, 0.016],
  [0.5, 0.3, 0.0131],
  [2, 0.14, 0.008],
];
/** Seconds until it is fully there: long enough not to click. */
const ATTACK = 0.005;
/** Everything sharper than this is taken off. */
const TOP = 2300;
/** The loudest point, far under a film's: it accompanies, it does not call. */
const PEAK = 0.125;
const SECONDS = 0.16;
const TAIL_SECONDS = 0.01;

export const drawSound = (rate: number): Float32Array => {
  const samples = new Float32Array(Math.round(SECONDS * rate));
  TONES.forEach(([ratio, level, fade]) => {
    // A pointer turned and shortened a little at every step: a fading sine without a single sine in the loop, since the
    // TV draws this on the thread that moves the launcher.
    const turn = (2 * Math.PI * PITCH * ratio) / rate;
    const shrink = Math.exp(-1 / (fade * rate));
    const [cos, sin] = [Math.cos(turn) * shrink, Math.sin(turn) * shrink];
    let [x, y] = [level, 0];
    for (let index = 0; index < samples.length; index++) {
      samples[index] += y;
      [x, y] = [x * cos - y * sin, x * sin + y * cos];
    }
  });
  const rising = Math.min(samples.length, Math.round(ATTACK * rate));
  for (let index = 0; index < rising; index++) {
    samples[index] *= 0.5 - 0.5 * Math.cos((Math.PI * index) / rising);
  }
  const keep = 1 - Math.exp((-2 * Math.PI * TOP) / rate);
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
  return samples.map((value, index) => ((value * PEAK) / loudest) * Math.min(1, (samples.length - 1 - index) / tail));
};
