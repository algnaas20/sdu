// A small QR code writer (ISO/IEC 18004): bytes, correction level M, versions 1 to 6. That is up to 106 characters, more
// than any address at home needs.

/** For each version: correction bytes in a block, blocks, data bytes in all. */
const SIZES = [
  { ec: 10, blocks: 1, data: 16 },
  { ec: 16, blocks: 1, data: 28 },
  { ec: 26, blocks: 1, data: 44 },
  { ec: 18, blocks: 2, data: 64 },
  { ec: 24, blocks: 2, data: 86 },
  { ec: 16, blocks: 4, data: 108 },
] as const;

const EXP: number[] = [];
const LOG: number[] = [];
for (let power = 0, value = 1; power < 255; power++) {
  EXP[power] = value;
  LOG[value] = power;
  value = value & 128 ? (value << 1) ^ 285 : value << 1;
}
const times = (a: number, b: number) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

const correction = (data: readonly number[], length: number) => {
  let generator = [1];
  for (let root = 0; root < length; root++) {
    const next = new Array<number>(generator.length + 1).fill(0);
    generator.forEach((factor, index) => {
      next[index] ^= factor;
      next[index + 1] ^= times(factor, EXP[root]);
    });
    generator = next;
  }
  const rest = [...data, ...new Array<number>(length).fill(0)];
  data.forEach((_, index) => {
    const lead = rest[index];
    generator.forEach((factor, offset) => {
      rest[index + offset] ^= times(factor, lead);
    });
  });
  return rest.slice(data.length);
};

const codewords = (text: string) => {
  const bytes = Array.from(new TextEncoder().encode(text));
  const version = SIZES.findIndex((size) => bytes.length + 2 <= size.data) + 1;
  if (!version) {
    return undefined;
  }
  const size = SIZES[version - 1];
  const bits: number[] = [];
  const put = (value: number, length: number) => {
    for (let bit = length - 1; bit >= 0; bit--) {
      bits.push((value >> bit) & 1);
    }
  };
  put(4, 4);
  put(bytes.length, 8);
  bytes.forEach((byte) => put(byte, 8));
  put(0, Math.min(4, size.data * 8 - bits.length));
  while (bits.length % 8) {
    bits.push(0);
  }
  const data: number[] = [];
  for (let index = 0; index < bits.length; index += 8) {
    data.push(bits.slice(index, index + 8).reduce((byte, bit) => byte * 2 + bit, 0));
  }
  for (let pad = 0; data.length < size.data; pad++) {
    data.push(pad % 2 ? 17 : 236);
  }
  const share = size.data / size.blocks;
  const long = Math.round((share % 1) * size.blocks);
  const blocks: number[][] = [];
  for (let block = 0, at = 0; block < size.blocks; block++) {
    const length = Math.floor(share) + (block >= size.blocks - long ? 1 : 0);
    blocks.push(data.slice(at, at + length));
    at += length;
  }
  const checks = blocks.map((block) => correction(block, size.ec));
  const all: number[] = [];
  for (let index = 0; index <= share; index++) {
    blocks.forEach((block) => index < block.length && all.push(block[index]));
  }
  for (let index = 0; index < size.ec; index++) {
    checks.forEach((check) => all.push(check[index]));
  }
  return { version, all };
};

const MASKS: readonly ((row: number, column: number) => boolean)[] = [
  (row, column) => (row + column) % 2 === 0,
  (row) => row % 2 === 0,
  (_, column) => column % 3 === 0,
  (row, column) => (row + column) % 3 === 0,
  (row, column) => (Math.floor(row / 2) + Math.floor(column / 3)) % 2 === 0,
  (row, column) => ((row * column) % 2) + ((row * column) % 3) === 0,
  (row, column) => (((row * column) % 2) + ((row * column) % 3)) % 2 === 0,
  (row, column) => (((row + column) % 2) + ((row * column) % 3)) % 2 === 0,
];

const penalty = (dark: readonly (readonly boolean[])[]) => {
  const size = dark.length;
  let total = 0;
  const lines = [dark, dark.map((_, index) => dark.map((row) => row[index]))];
  for (const line of lines) {
    for (const row of line) {
      let run = 1;
      for (let index = 1; index <= size; index++) {
        if (index < size && row[index] === row[index - 1]) {
          run++;
        } else {
          total += run >= 5 ? run - 2 : 0;
          run = 1;
        }
      }
      const text = row.map((cell) => (cell ? "1" : "0")).join("");
      total += 40 * (text.split(/(?=10111010000)|(?=00001011101)/).length - 1);
    }
  }
  let sum = 0;
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      sum += dark[row][column] ? 1 : 0;
      if (
        row &&
        column &&
        dark[row][column] === dark[row - 1][column] &&
        dark[row][column] === dark[row][column - 1] &&
        dark[row][column] === dark[row - 1][column - 1]
      ) {
        total += 3;
      }
    }
  }
  return total + 10 * Math.floor(Math.abs((sum * 20) / (size * size) - 10));
};

/** The dark fields, row by row; undefined when the text is too long. */
export const qrMatrix = (text: string): boolean[][] | undefined => {
  const words = codewords(text);
  if (!words) {
    return undefined;
  }
  const size = 17 + 4 * words.version;
  const fixed: (boolean | undefined)[][] = Array.from({ length: size }, () => new Array<undefined>(size).fill(undefined));
  const set = (row: number, column: number, on: boolean) => {
    if (row >= 0 && column >= 0 && row < size && column < size) {
      fixed[row][column] = on;
    }
  };
  for (const [top, left] of [
    [0, 0],
    [0, size - 7],
    [size - 7, 0],
  ]) {
    for (let row = -1; row <= 7; row++) {
      for (let column = -1; column <= 7; column++) {
        const ring = Math.max(Math.abs(row - 3), Math.abs(column - 3));
        set(top + row, left + column, ring !== 2 && ring < 4);
      }
    }
  }
  if (words.version > 1) {
    const middle = size - 7;
    for (let row = -2; row <= 2; row++) {
      for (let column = -2; column <= 2; column++) {
        set(middle + row, middle + column, Math.max(Math.abs(row), Math.abs(column)) !== 1);
      }
    }
  }
  for (let index = 8; index < size - 8; index++) {
    set(6, index, index % 2 === 0);
    set(index, 6, index % 2 === 0);
  }
  const format = (mask: number, into: (row: number, column: number, on: boolean) => void) => {
    // Level M is 00.
    let rest = mask << 10;
    for (let bit = 14; bit >= 10; bit--) {
      rest ^= rest & (1 << bit) ? 0x537 << (bit - 10) : 0;
    }
    const bits = ((mask << 10) | rest) ^ 0x5412;
    for (let bit = 0; bit < 15; bit++) {
      const on = Boolean((bits >> bit) & 1);
      if (bit < 8) {
        into(8, size - 1 - bit, on);
        into(bit < 6 ? bit : bit + 1, 8, on);
      } else {
        into(size - 15 + bit, 8, on);
        into(8, bit === 8 ? 7 : 14 - bit, on);
      }
    }
    into(size - 8, 8, true);
  };
  format(0, set);
  const stream = words.all.reduce<boolean[]>((bits, word) => {
    for (let bit = 7; bit >= 0; bit--) {
      bits.push(Boolean((word >> bit) & 1));
    }
    return bits;
  }, []);
  const places: [number, number][] = [];
  for (let right = size - 1, up = true; right > 0; right -= 2, up = !up) {
    right -= right === 6 ? 1 : 0;
    for (let step = 0; step < size; step++) {
      const row = up ? size - 1 - step : step;
      for (const column of [right, right - 1]) {
        if (fixed[row][column] === undefined) {
          places.push([row, column]);
        }
      }
    }
  }
  let best: { code: boolean[][]; points: number } | undefined;
  MASKS.forEach((mask, number) => {
    const code = fixed.map((row) => row.map(Boolean));
    places.forEach(([row, column], index) => {
      code[row][column] = Boolean(stream[index]) !== mask(row, column);
    });
    format(number, (row, column, on) => {
      code[row][column] = on;
    });
    const points = penalty(code);
    if (!best || points < best.points) {
      best = { code, points };
    }
  });
  return best?.code;
};
