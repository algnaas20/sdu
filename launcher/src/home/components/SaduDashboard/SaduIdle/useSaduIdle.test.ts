import { act, renderHook } from "@testing-library/preact";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const host = vi.hoisted(() => ({
  confirmIdleShown: vi.fn(() => Promise.resolve()),
  leaveIdle: vi.fn(() => Promise.resolve()),
  takeIdleRequest: vi.fn(() => Promise.resolve<string | undefined>("1798000000000")),
  wakeFromIdle: vi.fn(() => Promise.resolve()),
}));
const tv = vi.hoisted(() => ({ samsungFeatures: true, systemIdle: undefined as (() => boolean) | undefined }));
vi.mock("../../../../platform/tizen/saduIdleHost", () => host);
vi.mock("../../../../shared/tvSystem", () => ({ tvSystem: () => tv }));

import { useSaduIdle } from "./useSaduIdle";

const start = () => renderHook(() => useSaduIdle({ enabled: true, minutes: 1, mediaPlaying: () => false }));
const wait = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

beforeEach(() => {
  vi.useFakeTimers();
  tv.samsungFeatures = true;
  tv.systemIdle = undefined;
  host.leaveIdle.mockClear();
});
afterEach(() => vi.useRealTimers());

test("the event that brought Home to the front does not close the idle screen; a later Home key does", async () => {
  const { result, unmount } = start();
  await act(async () => {
    document.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(10);
  });
  expect(result.current.idle).toBe(true);
  await act(async () => {
    window.dispatchEvent(new Event("appcontrol"));
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(result.current.idle).toBe(true);
  await wait(2500);
  await act(async () => {
    window.dispatchEvent(new Event("appcontrol"));
    await vi.advanceTimersByTimeAsync(0);
  });
  expect(result.current.idle).toBe(false);
  expect(host.leaveIdle).toHaveBeenCalledTimes(1);
  unmount();
});

test("Home's own idle screen stays away once the TV's screen saver is SDU's, even if that came after the start", async () => {
  tv.samsungFeatures = false;
  let own = false;
  tv.systemIdle = () => own;
  const { result, unmount } = start();
  own = true;
  await wait(61000);
  expect(result.current.idle).toBe(false);
  own = false;
  document.dispatchEvent(new Event("keydown"));
  await wait(61000);
  expect(result.current.idle).toBe(true);
  unmount();
});
