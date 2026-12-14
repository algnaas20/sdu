import { afterEach, expect, test, vi } from "vitest";

import { markSaduIdleWake } from "./saduIdleWake";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("records an explicit wake before leaving the idle application", () => {
  const calls: string[] = [];
  const stream = {
    close: () => calls.push("closed"),
    write: () => calls.push("written"),
  };
  vi.stubGlobal("tizen", {
    filesystem: {
      resolve: (_path: string, success: (value: unknown) => void) =>
        success({
          createFile: () => ({
            openStream: (_mode: string, ready: (value: typeof stream) => void) => ready(stream),
          }),
        }),
    },
  });
  markSaduIdleWake(() => calls.push("exit"));
  expect(calls).toEqual(["written", "closed", "exit"]);
});

test("leaves once if private storage stops responding and ignores a late callback", () => {
  vi.useFakeTimers();
  let fail = () => undefined;
  vi.stubGlobal("tizen", {
    filesystem: {
      resolve: (_path: string, _success: unknown, failure: () => undefined) => {
        fail = failure;
      },
    },
  });
  const exit = vi.fn();
  markSaduIdleWake(exit);
  vi.advanceTimersByTime(1000);
  fail();
  expect(exit).toHaveBeenCalledTimes(1);
});
