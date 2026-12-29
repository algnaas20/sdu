import { afterEach, expect, test, vi } from "vitest";

import { type AndroidPartsBridge, createAndroidParts } from "./androidParts";

afterEach(() => vi.useRealTimers());

test("a part is on while any of its apps is, and a change counts only once the TV shows it", async () => {
  let there: Record<string, boolean> = { "com.google.android.katniss": true, "com.tcl.smartalexa": false };
  let obeys = true;
  const setPackages = vi.fn((change: string, id: number) => {
    const { off } = JSON.parse(change) as { off: string[][] };
    if (obeys) {
      there = Object.keys(there).reduce(
        (all, name) => ({ ...all, [name]: !off.some((part) => part.includes(name)) }),
        {},
      );
    }
    window.dispatchEvent(new CustomEvent("sdu-parts", { detail: { id, ok: true } }));
  });
  const bridge: AndroidPartsBridge = { packages: () => JSON.stringify(there), prepare: vi.fn(), setPackages };
  const tv = createAndroidParts(bridge);
  expect(await tv.read()).toEqual({ voice: true });
  obeys = false;
  expect(await tv.set({ voice: false })).toBe(false);
  obeys = true;
  // The TV has no ads of a maker SDU knows: nothing to do there.
  expect(await tv.set({ ads: false, voice: false })).toBe(true);
  expect(await tv.read()).toEqual({ voice: false });
});

test("a TV that never answers is no success", async () => {
  vi.useFakeTimers();
  const tv = createAndroidParts({ packages: () => "{}", prepare: vi.fn(), setPackages: vi.fn() });
  const ready = tv.prepare();
  await vi.advanceTimersByTimeAsync(90_000);
  expect(await ready).toBe(false);
});
