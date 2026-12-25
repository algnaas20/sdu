import { expect, test } from "vitest";

import { drawSound, SOUND_KINDS } from "./tones";

test("every sound starts and ends in silence, stays soft and is over at once", () => {
  SOUND_KINDS.forEach((kind) => {
    const samples = drawSound(kind, 48000);
    const loudest = samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
    expect(Math.abs(samples[0])).toBeLessThan(0.001);
    expect(Math.abs(samples[samples.length - 1])).toBeLessThan(0.001);
    expect(loudest).toBeGreaterThan(0.08);
    expect(loudest).toBeLessThan(0.2);
    // A tenth of its loudness after 65 ms: the ones that lingered were refused.
    const lingering = samples.slice(Math.round(0.065 * 48000));
    expect(lingering.reduce((most, value) => Math.max(most, Math.abs(value)), 0)).toBeLessThan(loudest / 10);
  });
});
