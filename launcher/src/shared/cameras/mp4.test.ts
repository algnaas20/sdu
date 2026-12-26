import { describe, expect, it } from "vitest";

import { filmHead, filmPicture, headOf, lengthened, piecesOf } from "./mp4";

const bytes = (hex: string) => new Uint8Array((hex.match(/../g) ?? []).map((pair) => parseInt(pair, 16)));
// The parameter sets of a 640x360 stream as an encoder writes them, and a stand-in for its whole picture.
const VIDEO = "40010c01ffff01600000030090000003000003003fba0240";
const SEQUENCE =
  "42010101600000030090000003000003003fa005020171f2e5ba4a4c2f016e04040a08000003000800000300a040";
const PICTURE = "4401c073c189";
const SLICE = "2601af0a0b0c";
const whole = bytes(["", VIDEO, SEQUENCE, PICTURE, SLICE].join("00000001"));

const nameAt = (film: Uint8Array, at: number) => String.fromCharCode(...film.subarray(at + 4, at + 8));
const lengthAt = (film: Uint8Array, at: number) => new DataView(film.buffer, film.byteOffset + at).getUint32(0);

describe("a camera's pictures as a film", () => {
  it("finds the pieces of a picture", () => {
    expect(piecesOf(whole).map((piece) => piece[0] >> 1)).toEqual([32, 33, 34, 19]);
  });
  it("reads what the stream is made with", () => {
    const head = headOf(whole, true);
    expect(head).toMatchObject({ width: 640, height: 360 });
    expect(head?.codec).toMatch(/^hvc1\.1\.6\.L63\.90$/);
    expect(headOf(bytes("00000001" + SLICE), true)).toBeUndefined();
  });
  it("keeps the parameter sets out of the pictures and their length before each piece", () => {
    expect(Array.from(lengthened(whole, true))).toEqual([0, 0, 0, 6, ...bytes(SLICE)]);
  });
  it("writes whole boxes, one behind the other", () => {
    const head = headOf(whole, true);
    if (!head) {
      throw new Error("no head");
    }
    const begin = filmHead(head);
    expect([nameAt(begin, 0), nameAt(begin, lengthAt(begin, 0))]).toEqual(["ftyp", "moov"]);
    expect(lengthAt(begin, 0) + lengthAt(begin, lengthAt(begin, 0))).toBe(begin.length);
    const one = filmPicture(lengthened(whole, true), { index: 1, lasts: 4500, time: 2 ** 33, whole: true });
    expect([nameAt(one, 0), nameAt(one, lengthAt(one, 0))]).toEqual(["moof", "mdat"]);
    expect(lengthAt(one, 0) + lengthAt(one, lengthAt(one, 0))).toBe(one.length);
  });
});
