import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import type { SettingsService } from "../../contracts/preferences";
import { setTvSystem, tvSystem } from "../tvSystem";

import { choosePart, keepLight, lightenNow, lightenState, lookAtParts, partWanted, prepareTv } from "./lighten";
import { ALWAYS_OFF, LIGHT, partsOff, type PartsState, partsToChange } from "./parts";

const before = tvSystem();
let tv: PartsState;
let kept: { saduParts: Record<string, boolean> | null };
const settings = {
  getSnapshot: () => kept,
  update: (next: Partial<typeof kept>) => (kept = { ...kept, ...next }),
} as unknown as Pick<SettingsService, "getSnapshot" | "update">;
const set = vi.fn((change: PartsState) => {
  tv = { ...tv, ...change };
  return Promise.resolve(true);
});
const prepare = vi.fn(() => Promise.resolve(true));

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  tv = { ads: true, phone: true, voice: true, control: true };
  kept = { saduParts: null };
  setTvSystem({ ...before, parts: { prepare, read: () => Promise.resolve(tv), set } });
});
afterEach(() => {
  setTvSystem(before);
  vi.useRealTimers();
});

describe("a lighter TV", () => {
  test("a TV that was never asked is left as it is", async () => {
    const stop = keepLight(settings);
    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000);
    stop();
    expect(set).not.toHaveBeenCalled();
  });

  test("the first start: his yes makes the TV SDU's, then turns off what he chose and nothing else", async () => {
    settings.update({ saduParts: { ...partsOff(ALWAYS_OFF) } });
    expect(await prepareTv(settings)).toBe(true);
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenCalledWith({ ads: false });
    expect(tv.voice).toBe(true);
    prepare.mockResolvedValueOnce(false);
    set.mockClear();
    expect(await prepareTv(settings)).toBe(false);
    expect(set).not.toHaveBeenCalled();
    expect(lightenState.getSnapshot().failed).toBe(true);
    // The button in the gear goes on from there, once.
    prepare.mockClear();
    expect(await lightenNow(settings)).toBe(true);
    expect(await lightenNow(settings)).toBe(true);
    expect(prepare).toHaveBeenCalledTimes(1);
  });

  test("what an update of the maker brought back goes off again; what he turned on stays", async () => {
    kept = { saduParts: partsOff(LIGHT) };
    tv = { ads: false, voice: true, phone: false };
    const stop = keepLight(settings);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(set).toHaveBeenCalledWith({ voice: false });
    set.mockClear();
    // The tile of casting turns it on without the settings.
    partWanted("phone");
    tv = { ...tv, phone: true };
    await vi.advanceTimersByTimeAsync(7 * 60 * 60_000);
    stop();
    expect(kept.saduParts?.phone).toBe(true);
    expect(set).not.toHaveBeenCalled();
  });

  test("the button does it again and keeps what he wants", async () => {
    await choosePart(settings, "voice", true);
    set.mockClear();
    expect(await lightenNow(settings)).toBe(true);
    expect(tv).toEqual({ ads: false, control: true, phone: false, voice: true });
    expect((await lookAtParts())?.ads).toBe(false);
    expect(lightenState.getSnapshot()).toMatchObject({ busy: false, failed: false });
  });

  test("only what is on and unwanted is changed", () => {
    expect(partsToChange({ ads: false, voice: true, games: false }, { ads: false, games: true, voice: false })).toEqual(
      {
        games: false,
      },
    );
    // A Samsung that was tuned by hand before turns it off anew with every start.
    expect(partsToChange({ iphone: true, voice: true }, { iphone: false, voice: true }, true)).toEqual({ iphone: true });
  });
});
