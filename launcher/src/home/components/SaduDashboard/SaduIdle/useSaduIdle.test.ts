import { act, renderHook } from "@testing-library/preact";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const host = vi.hoisted(() => ({
  confirmIdleShown: vi.fn(() => Promise.resolve()),
  leaveIdle: vi.fn(() => Promise.resolve()),
  takeIdleRequest: vi.fn(() => Promise.resolve<string | undefined>("1798000000000")),
  wakeFromIdle: vi.fn(() => Promise.resolve(true)),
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
  host.takeIdleRequest.mockResolvedValue("1798000000000");
  host.wakeFromIdle.mockResolvedValue(true);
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

test("one key ends it, and with nobody touching the TV after that it comes back", async () => {
  host.takeIdleRequest.mockResolvedValue(undefined);
  const { result, unmount } = start();
  await wait(61000);
  expect(result.current.idle).toBe(true);
  await act(() => result.current.wake());
  expect(result.current.idle).toBe(false);
  await wait(61000);
  expect(result.current.idle).toBe(true);
  unmount();
});

test("over an app the screen waits for that app; with none to come back Home shows at once", async () => {
  const { result, unmount } = start();
  await wait(10);
  await act(() => result.current.wake());
  await wait(1000);
  expect(result.current.idle).toBe(true);
  await wait(6000);
  expect(result.current.idle).toBe(false);
  unmount();

  host.wakeFromIdle.mockResolvedValue(false);
  const again = start();
  await wait(10);
  expect(again.result.current.idle).toBe(true);
  await act(() => again.result.current.wake());
  await wait(10);
  expect(again.result.current.idle).toBe(false);
  again.unmount();
});

test("the Home key on Android ends Home's own idle screen", async () => {
  tv.samsungFeatures = false;
  const { result, unmount } = start();
  await wait(61000);
  expect(result.current.idle).toBe(true);
  await act(() => void window.dispatchEvent(new Event("sdu-home")));
  expect(result.current.idle).toBe(false);
  unmount();
});

test("a camera that filled the screen holds the idle screen back, and the wait begins when it is closed", async () => {
  host.takeIdleRequest.mockResolvedValue(undefined);
  const { result, rerender, unmount } = renderHook(
    ({ busy }: { busy: boolean }) => useSaduIdle({ busy, enabled: true, minutes: 1, mediaPlaying: () => false }),
    { initialProps: { busy: true } },
  );
  await wait(200_000);
  expect(result.current.idle).toBe(false);
  // Back closes it, and that key is the last one.
  window.dispatchEvent(new Event("keydown"));
  rerender({ busy: false });
  await wait(59_000);
  expect(result.current.idle).toBe(false);
  await wait(2000);
  expect(result.current.idle).toBe(true);
  unmount();
});
