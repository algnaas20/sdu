import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import type { SettingsService } from "../../contracts/preferences";
import { setTvSystem, tvSystem } from "../tvSystem";

import {
  choosePart,
  heavyParts,
  keepLight,
  keepSetUp,
  lighten,
  lightenState,
  lookAtParts,
  partWanted,
  prepareTv,
  setUp,
} from "./lighten";
import { LIGHT, partsOff, type PartsState, partsToChange } from "./parts";

const before = tvSystem();
let tv: PartsState;
let kept: { saduParts: Record<string, boolean> | null };
let allowed = true;
const settings = {
  getSnapshot: () => kept,
  update: (next: Partial<typeof kept>) => (kept = { ...kept, ...next }),
} as unknown as Pick<SettingsService, "getSnapshot" | "update">;
const set = vi.fn((change: PartsState) => {
  tv = { ...tv, ...change };
  return Promise.resolve(true);
});
const read = vi.fn((): Promise<PartsState | undefined> => Promise.resolve(tv));
const prepare = vi.fn(() => Promise.resolve(true));
const HOUR_MS = 60 * 60_000;

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  tv = { ads: true, phone: true, voice: true, control: true };
  kept = { saduParts: null };
  allowed = true;
  keepSetUp("done");
  setTvSystem({
    ...before,
    parts: { prepare, read, set },
    permission: { allowed: () => allowed, ask: () => undefined, refused: () => false },
  });
});
afterEach(() => {
  setTvSystem(before);
  vi.useRealTimers();
});

describe("a lighter TV", () => {
  test("a TV that was never asked is left as it is", async () => {
    const stop = keepLight(settings);
    await vi.advanceTimersByTimeAsync(24 * HOUR_MS);
    stop();
    expect(set).not.toHaveBeenCalled();
  });

  test("ads only is ads only, also when it takes a second try from the gear", async () => {
    settings.update({ saduParts: { ads: false } });
    prepare.mockResolvedValueOnce(false);
    expect(await prepareTv(settings)).toBe(false);
    expect(set).not.toHaveBeenCalled();
    expect(lightenState.getSnapshot().failed).toBe(true);
    expect(setUp()).toBe("unfinished");
    expect(await prepareTv(settings)).toBe(true);
    expect(setUp()).toBe("done");
    expect(tv).toEqual({ ads: false, phone: true, voice: true, control: true });
  });

  test("on a TV that is SDU's already nothing but the choice is done", async () => {
    kept = { saduParts: { ...partsOff(LIGHT), phone: true } };
    await lookAtParts();
    expect(heavyParts({ saduParts: { phone: true } })).toEqual(["voice"]);
    expect(await lighten(settings)).toBe(true);
    expect(prepare).not.toHaveBeenCalled();
    expect(tv).toEqual({ ads: false, phone: true, voice: false, control: true });
  });

  test("a switch pressed while the TV is still at the one before is done after it", async () => {
    tv = { extras: false, voice: false };
    await lookAtParts();
    let done: (ok: boolean) => void = () => undefined;
    set.mockImplementationOnce((change) => {
      tv = { ...tv, ...change };
      return new Promise((resolve) => (done = resolve));
    });
    const first = choosePart(settings, "voice", true);
    const second = choosePart(settings, "extras", true);
    expect(lightenState.getSnapshot()).toMatchObject({ busy: true, now: { extras: true, voice: true } });
    await vi.advanceTimersByTimeAsync(0);
    done(true);
    expect(await first).toBe(true);
    // The TV was asked after the first; the second switch does not jump back meanwhile.
    expect(lightenState.getSnapshot().now?.extras).toBe(true);
    expect(await second).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(tv).toEqual({ extras: true, voice: true });
    expect(lightenState.getSnapshot()).toMatchObject({ busy: false, failed: false });
  });

  test("an answer that does not come takes nothing off the page, and is said", async () => {
    await lookAtParts();
    set.mockResolvedValueOnce(false);
    read.mockResolvedValueOnce(undefined);
    expect(await choosePart(settings, "voice", false)).toBe(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(lightenState.getSnapshot()).toMatchObject({ busy: false, failed: true, now: { ads: true } });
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
    await vi.advanceTimersByTimeAsync(7 * HOUR_MS);
    stop();
    expect(kept.saduParts?.phone).toBe(true);
    expect(set).not.toHaveBeenCalled();
  });

  test("after a no to the TV's own question it is not asked again by itself", async () => {
    kept = { saduParts: partsOff(LIGHT) };
    allowed = false;
    const stop = keepLight(settings);
    await vi.advanceTimersByTimeAsync(24 * HOUR_MS);
    stop();
    expect(set).not.toHaveBeenCalled();
  });

  test("only what is on and unwanted is changed", () => {
    expect(partsToChange({ ads: false, voice: true, games: false }, { ads: false, games: true, voice: false })).toEqual(
      { games: false },
    );
    // A Samsung that was tuned by hand before turns it off anew with every start.
    expect(partsToChange({ iphone: true, voice: true }, { iphone: false, voice: true }, true)).toEqual({ iphone: true });
  });
});
