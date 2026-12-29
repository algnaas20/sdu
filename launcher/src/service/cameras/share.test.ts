// @vitest-environment node
import { afterEach, expect, test } from "vitest";

import { readCode } from "../../shared/copySettings/copySettings";

import { openShare, takeShare } from "./share";

const PORT = 38_796;
let open: Awaited<ReturnType<typeof openShare>>;
afterEach(() => open?.close());

test("who has the code takes the settings, and nobody else", async () => {
  open = await openShare('{"is":"samhan-settings"}', PORT);
  const code = open?.code ?? "";
  expect(readCode(code)).toBeDefined();
  expect(await takeShare(code, PORT)).toBe('{"is":"samhan-settings"}');
  // More than one TV may take them.
  expect(await takeShare(code, PORT)).toBe('{"is":"samhan-settings"}');
  const wrong = code.slice(0, -1) + ((Number(code.slice(-1)) + 1) % 10);
  expect(await takeShare(wrong, PORT)).toBe("");
});

test("after some wrong codes the door is closed", async () => {
  open = await openShare("{}", PORT + 1);
  const code = open?.code ?? "";
  const wrong = code.slice(0, -1) + ((Number(code.slice(-1)) + 1) % 10);
  for (let turn = 0; turn < 8; turn++) {
    await takeShare(wrong, PORT + 1);
  }
  expect(await takeShare(code, PORT + 1)).toBe("");
});

test("nobody there is no settings", async () => {
  expect(await takeShare("", PORT + 2)).toBe("");
  expect(await takeShare("1 0000", PORT + 2, "127.0.0.1")).toBe("");
});
