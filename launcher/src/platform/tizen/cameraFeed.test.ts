import { describe, expect, it } from "vitest";

import { type CameraPart, createCutter } from "./cameraFeed";

const sent = (kind: number, timeUs: number, data: readonly number[]) => {
  const bytes = new Uint8Array(13 + data.length);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 9 + data.length);
  view.setUint8(4, kind);
  view.setFloat64(5, timeUs);
  bytes.set(data, 13);
  return bytes;
};

describe("the pictures the service sends", () => {
  it("come out whole however the network cuts them", () => {
    const all = new Uint8Array([...sent(3, 0, [1, 2, 3]), ...sent(2, 50_000, [4]), ...sent(0, 100_000, [5, 6])]);
    for (const size of [1, 5, 14, all.length]) {
      const parts: CameraPart[] = [];
      const cut = createCutter((part) => parts.push(part));
      for (let at = 0; at < all.length; at += size) {
        cut(all.slice(at, at + size));
      }
      expect(parts.map(({ data, ...rest }) => ({ ...rest, data: Array.from(data) }))).toEqual([
        { hevc: true, whole: true, timeUs: 0, data: [1, 2, 3] },
        { hevc: true, whole: false, timeUs: 50_000, data: [4] },
        { hevc: false, whole: false, timeUs: 100_000, data: [5, 6] },
      ]);
    }
  });
});
