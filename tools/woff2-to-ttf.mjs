// woff2-to-ttf.mjs <font.woff2> <font.ttf> : Android's Typeface reads no WOFF2, and the idle screen of the Android TVs is
// drawn without a page (IdleCard.java). Undoes the WOFF2 packing (https://www.w3.org/TR/WOFF2/): brotli, then the
// transformed glyf table.
import { readFileSync, writeFileSync } from "node:fs";
import { brotliDecompressSync } from "node:zlib";

const [from, to] = process.argv.slice(2);
const file = readFileSync(from);
if (file.toString("latin1", 0, 4) !== "wOF2") throw new Error("Not a WOFF2 font");
const TAGS =
  "cmap head hhea hmtx maxp name OS/2 post cvt_ fpgm glyf loca prep CFF_ VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG_ sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill"
    .split(" ")
    .map((tag) => tag.replace("_", " "));
let at = 48;
const base128 = () => {
  let value = 0;
  for (;;) {
    const byte = file[at++];
    value = value * 128 + (byte & 127);
    if (!(byte & 128)) return value;
  }
};
const tables = Array.from({ length: file.readUInt16BE(12) }, () => {
  const flags = file[at++];
  const tag = (flags & 63) === 63 ? file.toString("latin1", at, (at += 4)) : TAGS[flags & 63];
  const version = flags >> 6;
  const length = base128();
  const packed = tag === "glyf" || tag === "loca" ? version === 0 : version !== 0;
  return { tag, length, packed, stored: packed ? base128() : length };
});
const data = brotliDecompressSync(file.subarray(at, at + file.readUInt32BE(20)));
let offset = 0;
for (const table of tables) {
  table.data = data.subarray(offset, (offset += table.stored));
  if (table.packed && table.tag !== "glyf" && table.tag !== "loca") throw new Error("Packed " + table.tag);
}
const find = (tag) => tables.find((table) => table.tag === tag);

const reader = (data) => {
  let place = 0;
  return { byte: () => data[place++], take: (size) => data.subarray(place, (place += size)) };
};

/** Bytes that place one part of a composite glyph: one factor, two, or a whole matrix. */
const scaleBytes = (kind) => {
  if (kind & 8) return 2;
  if (kind & 0x40) return 4;
  return kind & 0x80 ? 8 : 0;
};

const unpackGlyphs = (source) => {
  const count = source.readUInt16BE(4);
  const sizes = Array.from({ length: 7 }, (_, index) => source.readUInt32BE(8 + index * 4));
  let start = 36;
  const [contours, points, flags, glyphs, composites, boxes, instructions] = sizes.map((size) => {
    start += size;
    return reader(source.subarray(start - size, start));
  });
  const bitmap = boxes.take(4 * ((count + 31) >> 5));
  const short255 = ({ byte }) => {
    const code = byte();
    if (code === 253) return (byte() << 8) + byte();
    if (code === 255) return 253 + byte();
    return code === 254 ? 506 + byte() : code;
  };
  const int16 = (values) => {
    const buffer = Buffer.alloc(values.length * 2);
    values.forEach((value, index) => buffer.writeInt16BE(value, index * 2));
    return buffer;
  };
  const uint16 = (value) => Buffer.from([value >> 8, value & 255]);
  const signed = (flag, value) => (flag & 1 ? value : -value);
  const step = (flag) => {
    if (flag < 10) return [0, signed(flag, ((flag & 14) << 7) + glyphs.byte())];
    if (flag < 20) return [signed(flag, (((flag - 10) & 14) << 7) + glyphs.byte()), 0];
    if (flag < 84) {
      const high = flag - 20;
      const low = glyphs.byte();
      return [signed(flag, 1 + (high & 0x30) + (low >> 4)), signed(flag >> 1, 1 + ((high & 12) << 2) + (low & 15))];
    }
    if (flag < 120) {
      const high = flag - 84;
      const x = 1 + (Math.floor(high / 12) << 8) + glyphs.byte();
      return [signed(flag, x), signed(flag >> 1, 1 + (((high % 12) >> 2) << 8) + glyphs.byte())];
    }
    const one = glyphs.byte();
    const two = glyphs.byte();
    if (flag < 124)
      return [signed(flag, (one << 4) + (two >> 4)), signed(flag >> 1, ((two & 15) << 8) + glyphs.byte())];
    return [signed(flag, (one << 8) + two), signed(flag >> 1, (glyphs.byte() << 8) + glyphs.byte())];
  };
  const out = [];
  for (let glyph = 0; glyph < count; glyph++) {
    const boxed = bitmap[glyph >> 3] & (0x80 >> (glyph & 7));
    const parts = contours.take(2).readInt16BE();
    if (!parts) {
      out.push(Buffer.alloc(0));
      continue;
    }
    if (parts < 0) {
      const body = [];
      let more = true;
      let hinted = false;
      while (more) {
        const first = composites.take(2);
        const kind = first.readUInt16BE();
        body.push(first, composites.take(2 + (kind & 1 ? 4 : 2) + scaleBytes(kind)));
        hinted ||= Boolean(kind & 0x100);
        more = Boolean(kind & 0x20);
      }
      const size = hinted ? short255(glyphs) : 0;
      out.push(
        Buffer.concat([
          int16([parts]),
          boxes.take(8),
          ...body,
          ...(hinted ? [uint16(size), instructions.take(size)] : []),
        ]),
      );
      continue;
    }
    const ends = [];
    let last = -1;
    for (let part = 0; part < parts; part++) ends.push((last += short255(points)));
    const curve = [];
    const xs = [];
    const ys = [];
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    let x = 0;
    let y = 0;
    for (let point = 0; point <= last; point++) {
      const flag = flags.byte();
      const [dx, dy] = step(flag & 127);
      x += dx;
      y += dy;
      curve.push(flag & 128 ? 0 : 1);
      xs.push(dx);
      ys.push(dy);
      box[0] = Math.min(box[0], x);
      box[1] = Math.min(box[1], y);
      box[2] = Math.max(box[2], x);
      box[3] = Math.max(box[3], y);
    }
    const size = short255(glyphs);
    out.push(
      Buffer.concat([
        int16([parts]),
        boxed ? boxes.take(8) : int16(box),
        ...ends.map(uint16),
        uint16(size),
        instructions.take(size),
        Buffer.from(curve),
        int16(xs),
        int16(ys),
      ]),
    );
  }
  return out.map((glyph) => (glyph.length % 4 ? Buffer.concat([glyph, Buffer.alloc(4 - (glyph.length % 4))]) : glyph));
};

const glyphs = unpackGlyphs(find("glyf").data);
find("glyf").data = Buffer.concat(glyphs);
const places = Buffer.alloc((glyphs.length + 1) * 4);
glyphs.reduce((sum, glyph, index) => {
  places.writeUInt32BE(sum + glyph.length, (index + 1) * 4);
  return sum + glyph.length;
}, 0);
find("loca").data = places;
const head = Buffer.from(find("head").data);
head.writeUInt32BE(0, 8);
head.writeInt16BE(1, 50);
find("head").data = head;

const sum = (buffer) => {
  let total = 0;
  for (let index = 0; index < buffer.length; index += 4) {
    total =
      (total +
        ((buffer[index] << 24) |
          ((buffer[index + 1] ?? 0) << 16) |
          ((buffer[index + 2] ?? 0) << 8) |
          (buffer[index + 3] ?? 0))) >>>
      0;
  }
  return total;
};
const sorted = [...tables].sort((one, other) => (one.tag < other.tag ? -1 : 1));
const power = Math.floor(Math.log2(sorted.length));
const start = Buffer.alloc(12 + sorted.length * 16);
start.writeUInt32BE(0x00010000, 0);
start.writeUInt16BE(sorted.length, 4);
start.writeUInt16BE(16 << power, 6);
start.writeUInt16BE(power, 8);
start.writeUInt16BE(sorted.length * 16 - (16 << power), 10);
let place = start.length;
const bodies = sorted.map(({ tag, data: body }, index) => {
  const entry = 12 + index * 16;
  start.write(tag, entry, "latin1");
  start.writeUInt32BE(sum(body), entry + 4);
  start.writeUInt32BE(place, entry + 8);
  start.writeUInt32BE(body.length, entry + 12);
  const padded = Buffer.concat([body, Buffer.alloc((4 - (body.length % 4)) % 4)]);
  place += padded.length;
  return padded;
});
const font = Buffer.concat([start, ...bodies]);
const headAt = start.readUInt32BE(12 + sorted.findIndex(({ tag }) => tag === "head") * 16 + 8);
font.writeUInt32BE((0xb1b0afba - sum(font)) >>> 0, headAt + 8);
writeFileSync(to, font);
console.log(to, font.length, "bytes,", glyphs.length, "glyphs");
