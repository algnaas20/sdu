import { expect, test } from "vitest";

import { parseIdleRequest } from "./saduIdleHost";

const now = 1798090384000;

test("answers only a fresh request of the watcher", () => {
  expect(parseIdleRequest(String(now - 800) + "\n", now)).toBe(String(now - 800));
  expect(parseIdleRequest(String(now - 60000), now)).toBeUndefined();
  expect(parseIdleRequest("", now)).toBeUndefined();
  expect(parseIdleRequest("$(reboot)", now)).toBeUndefined();
  expect(parseIdleRequest(undefined, now)).toBeUndefined();
});
