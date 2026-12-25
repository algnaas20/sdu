import { expect, test } from "vitest";

import { drawSound, SOUND_KINDS, SOUND_NAMES } from "./tones";

test("every sound starts and ends in silence, stays soft and is over soon", () => {
  SOUND_KINDS.forEach((kind) =>
    SOUND_NAMES.forEach((name) => {
      const samples = drawSound(kind, name, 48000);
      const loudest = samples.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
      expect(Math.abs(samples[0])).toBeLessThan(0.001);
      expect(Math.abs(samples[samples.length - 1])).toBeLessThan(0.001);
      expect(loudest).toBeGreaterThan(0.1);
      expect(loudest).toBeLessThan(0.3);
      expect(samples.length).toBeLessThan(0.8 * 48000);
    }),
  );
});
