import { hex } from "./hex";

/** What the browser has to know about a stream before its first picture. */
export interface PictureHead {
  /** How the browser names it (RFC 6381). */
  readonly codec: string;
  readonly height: number;
  /** The decoder's own record: `hvcC` or `avcC`. */
  readonly record: Uint8Array;
  readonly width: number;
}

const HEVC_VIDEO = 32;
const HEVC_SEQUENCE = 33;
const HEVC_PICTURE = 34;
const AVC_SEQUENCE = 7;
const AVC_PICTURE = 8;

/** The pieces of a picture, each without its start code. */
export const piecesOf = (picture: Uint8Array): Uint8Array[] => {
  const starts: number[] = [];
  for (let at = 0; at + 3 < picture.length; at++) {
    // Three bytes at a time where the third cannot belong to a start code: most of a picture.
    if (picture[at + 2] > 1) {
      at += 2;
    } else if (picture[at] === 0 && picture[at + 1] === 0 && picture[at + 2] === 1) {
      starts.push(at + 3);
      at += 2;
    }
  }
  return starts.map((start, index) => {
    let end = index + 1 < starts.length ? starts[index + 1] - 3 : picture.length;
    while (end > start && picture[end - 1] === 0) {
      end--;
    }
    return picture.subarray(start, end);
  });
};

/** Reads a parameter set bit by bit, without the bytes that only keep a start code from appearing inside. */
const bitsOf = (piece: Uint8Array) => {
  const bytes: number[] = [];
  let zeros = 0;
  piece.forEach((value) => {
    if (zeros >= 2 && value === 3) {
      zeros = 0;
      return;
    }
    zeros = value ? 0 : zeros + 1;
    bytes.push(value);
  });
  let at = 0;
  const read = (count: number) => {
    let value = 0;
    for (let bit = 0; bit < count; bit++, at++) {
      value = value * 2 + (((bytes[at >> 3] ?? 0) >> (7 - (at & 7))) & 1);
    }
    return value;
  };
  const golomb = () => {
    let zero = 0;
    while (zero < 32 && at < bytes.length * 8 && !read(1)) {
      zero++;
    }
    return 2 ** zero - 1 + read(zero);
  };
  return { bytes, golomb, read, skip: (count: number) => (at += count) };
};

type Part = Uint8Array | readonly number[];

const joined = (parts: readonly Part[]): Uint8Array<ArrayBuffer> => {
  const whole = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let at = 0;
  parts.forEach((part) => {
    whole.set(part, at);
    at += part.length;
  });
  return whole;
};
const flat = (groups: readonly (readonly Part[])[]) => ([] as readonly Part[]).concat(...groups);
const two = (value: number) => [(value >> 8) & 255, value & 255];
const four = (value: number) => [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255];
const eight = (value: number) => [...four(Math.floor(value / 2 ** 32)), ...four(value % 2 ** 32)];

const hevcHead = (pieces: readonly Uint8Array[]): PictureHead | undefined => {
  const sets = [HEVC_VIDEO, HEVC_SEQUENCE, HEVC_PICTURE].map((kind) =>
    pieces.find((piece) => ((piece[0] >> 1) & 63) === kind),
  );
  const [, sequence] = sets;
  if (!sequence || !sets[0] || !sets[2]) {
    return undefined;
  }
  const bits = bitsOf(sequence);
  bits.skip(16 + 4);
  const layers = bits.read(3);
  const nested = bits.read(1);
  // Profile, what else can play it, limits and level: the record repeats them as they are.
  const general = bits.bytes.slice(3, 15);
  bits.skip(96);
  const more = Array.from({ length: layers }, () => [bits.read(1), bits.read(1)]);
  if (layers) {
    bits.skip((8 - layers) * 2);
  }
  more.forEach(([profile, level]) => bits.skip((profile ? 88 : 0) + (level ? 8 : 0)));
  bits.golomb();
  const chroma = bits.golomb();
  if (chroma === 3) {
    bits.skip(1);
  }
  let width = bits.golomb();
  let height = bits.golomb();
  if (bits.read(1)) {
    const across = chroma === 1 || chroma === 2 ? 2 : 1;
    const down = chroma === 1 ? 2 : 1;
    width -= (bits.golomb() + bits.golomb()) * across;
    height -= (bits.golomb() + bits.golomb()) * down;
  }
  const [luma, colour] = [bits.golomb(), bits.golomb()];
  let compatible = 0;
  for (let bit = 0; bit < 32; bit++) {
    compatible = compatible * 2 + ((general[1 + Math.floor((31 - bit) / 8)] >> (bit % 8)) & 1);
  }
  const limits = general.slice(5, 11);
  while (limits.length && !limits[limits.length - 1]) {
    limits.pop();
  }
  return {
    width,
    height,
    codec: [
      "hvc1",
      ["", "A", "B", "C"][general[0] >> 6] + (general[0] & 31),
      compatible.toString(16).toUpperCase(),
      (general[0] & 32 ? "H" : "L") + general[11],
      ...limits.map((limit) => limit.toString(16).toUpperCase()),
    ].join("."),
    record: joined([
      [1, ...general, 0xf0, 0, 0xfc, 0xfc | chroma, 0xf8 | luma, 0xf8 | colour, 0, 0],
      [((layers + 1) << 3) | (nested << 2) | 3, sets.length],
      ...flat(
        sets.map((set, index) => (set ? [[0x80 | (HEVC_VIDEO + index), 0, 1, ...two(set.length)], set] : [])),
      ),
    ]),
  };
};

const avcHead = (pieces: readonly Uint8Array[]): PictureHead | undefined => {
  const sequence = pieces.find((piece) => (piece[0] & 31) === AVC_SEQUENCE);
  const picture = pieces.find((piece) => (piece[0] & 31) === AVC_PICTURE);
  if (!sequence || !picture) {
    return undefined;
  }
  const bits = bitsOf(sequence);
  bits.skip(8);
  const profile = bits.read(8);
  bits.skip(16);
  bits.golomb();
  let chroma = 1;
  if ([100, 110, 122, 244, 44, 83, 86, 118, 128].includes(profile)) {
    chroma = bits.golomb();
    if (chroma === 3) {
      bits.skip(1);
    }
    bits.golomb();
    bits.golomb();
    bits.skip(1);
    if (bits.read(1)) {
      // Lists of its own for scaling: no camera sends them, and nothing after them could be read.
      return undefined;
    }
  }
  bits.golomb();
  const order = bits.golomb();
  if (order === 0) {
    bits.golomb();
  } else if (order === 1) {
    bits.skip(1);
    bits.golomb();
    bits.golomb();
    for (let left = bits.golomb(); left > 0; left--) {
      bits.golomb();
    }
  }
  bits.golomb();
  bits.skip(1);
  let width = (bits.golomb() + 1) * 16;
  const rows = bits.golomb() + 1;
  const whole = bits.read(1);
  let height = rows * 16 * (2 - whole);
  if (!whole) {
    bits.skip(1);
  }
  bits.skip(1);
  if (bits.read(1)) {
    const across = chroma === 1 || chroma === 2 ? 2 : 1;
    const down = (chroma === 1 ? 2 : 1) * (2 - whole);
    width -= (bits.golomb() + bits.golomb()) * across;
    height -= (bits.golomb() + bits.golomb()) * down;
  }
  return {
    width,
    height,
    codec: "avc1." + hex(sequence[1]) + hex(sequence[2]) + hex(sequence[3]),
    record: joined([
      [1, sequence[1], sequence[2], sequence[3], 0xff, 0xe1, ...two(sequence.length)],
      sequence,
      [1, ...two(picture.length)],
      picture,
    ]),
  };
};

/** What a whole picture says about its stream; undefined when it brings no parameter sets. */
export const headOf = (picture: Uint8Array, hevc: boolean) =>
  hevc ? hevcHead(piecesOf(picture)) : avcHead(piecesOf(picture));

const PARAMETERS = { avc: [AVC_SEQUENCE, AVC_PICTURE], hevc: [HEVC_VIDEO, HEVC_SEQUENCE, HEVC_PICTURE] };

/** The same picture the way a file keeps it: the length before each piece, the parameter sets left to the record. */
export const lengthened = (picture: Uint8Array, hevc: boolean) =>
  joined(
    flat(
      piecesOf(picture)
        .filter((piece) =>
          hevc ? !PARAMETERS.hevc.includes((piece[0] >> 1) & 63) : !PARAMETERS.avc.includes(piece[0] & 31),
        )
        .map((piece) => [four(piece.length), piece]),
    ),
  );

const box = (name: string, ...parts: readonly Part[]) => {
  const body = joined(parts);
  return joined([four(body.length + 8), [...name].map((letter) => letter.charCodeAt(0)), body]);
};
const zeros = (count: number) => new Array<number>(count).fill(0);
const MATRIX = [...four(65_536), ...zeros(12), ...four(65_536), ...zeros(12), ...four(16_384)];
/** Parts of a second in the file: the clock of the cameras. */
export const TICKS = 90_000;

/** The beginning of the film the browser is fed (ISO/IEC 14496-12, in fragments). */
export const filmHead = ({ codec, height, record, width }: PictureHead) => {
  const hevc = codec.startsWith("hvc1");
  const sample = box(
    hevc ? "hvc1" : "avc1",
    [...zeros(7), 1, ...zeros(16), ...two(width), ...two(height), 0, 72, 0, 0, 0, 72, 0, 0, ...zeros(4), 0, 1],
    [...zeros(32), 0, 24, 255, 255],
    box(hevc ? "hvcC" : "avcC", record),
  );
  const table = box(
    "stbl",
    box("stsd", [...zeros(7), 1], sample),
    box("stts", zeros(8)),
    box("stsc", zeros(8)),
    box("stsz", zeros(12)),
    box("stco", zeros(8)),
  );
  const media = box(
    "mdia",
    box("mdhd", [...zeros(12), ...four(TICKS), ...zeros(4), 0x55, 0xc4, 0, 0]),
    box("hdlr", [...zeros(8), 0x76, 0x69, 0x64, 0x65, ...zeros(12), 0]),
    box(
      "minf",
      box("vmhd", [0, 0, 0, 1, ...zeros(8)]),
      box("dinf", box("dref", [...zeros(7), 1], box("url ", [0, 0, 0, 1]))),
      table,
    ),
  );
  return joined([
    box("ftyp", [0x69, 0x73, 0x6f, 0x36, 0, 0, 0, 1, 0x69, 0x73, 0x6f, 0x36]),
    box(
      "moov",
      box("mvhd", [...zeros(12), ...four(1000), ...zeros(4), 0, 1, 0, 0, 1, 0, ...zeros(10)], MATRIX, [
        ...zeros(24),
        ...four(2),
      ]),
      box(
        "trak",
        box("tkhd", [0, 0, 0, 3, ...zeros(8), ...four(1), ...zeros(24)], MATRIX, [...two(width), 0, 0], [
          ...two(height),
          0,
          0,
        ]),
        media,
      ),
      box("mvex", box("trex", [...zeros(4), ...four(1), ...four(1), ...zeros(12)])),
    ),
  ]);
};

/** One picture of that film. */
export const filmPicture = (
  data: Uint8Array,
  { index, lasts, time, whole }: { index: number; lasts: number; time: number; whole: boolean },
) => {
  const moof = (offset: number) =>
    box(
      "moof",
      box("mfhd", [...zeros(4), ...four(index)]),
      box(
        "traf",
        box("tfhd", [0, 2, 0, 0, ...four(1)]),
        box("tfdt", [1, 0, 0, 0, ...eight(time)]),
        // Where the picture lies, how long it lasts, its length, and whether others lean on it.
        box("trun", [0, 0, 7, 1, ...four(1), ...four(offset), ...four(lasts), ...four(data.length)], [
          ...(whole ? [2, 0, 0, 0] : [1, 1, 0, 0]),
        ]),
      ),
    );
  const { length } = moof(0);
  return joined([moof(length + 8), four(data.length + 8), [0x6d, 0x64, 0x61, 0x74], data]);
};
