/** One picture as SDU's service sends it. */
export interface CameraPart {
  /** With a start code before each of its pieces. */
  readonly data: Uint8Array;
  readonly hevc: boolean;
  readonly timeUs: number;
  /** Needs no picture before it. */
  readonly whole: boolean;
}

/** One way of putting pictures on the screen. */
export interface CameraScreen {
  end(): void;
  /** Nothing more comes: shows what is still on its way. */
  finish(): Promise<void>;
  take(part: CameraPart): void;
}

const HEAD = 9;
const HEVC = 2;
const WHOLE = 1;

/** Cuts what the service sends into pictures: length, kind, time, picture (service/cameras/index.ts). */
export const createCutter = (take: (part: CameraPart) => void) => {
  let rest: Uint8Array = new Uint8Array(0);
  return (chunk: Uint8Array) => {
    if (rest.length) {
      const both = new Uint8Array(rest.length + chunk.length);
      both.set(rest);
      both.set(chunk, rest.length);
      rest = both;
    } else {
      rest = chunk;
    }
    let at = 0;
    while (rest.length - at >= 4) {
      const view = new DataView(rest.buffer, rest.byteOffset + at);
      const length = view.getUint32(0);
      if (rest.length - at < 4 + length) {
        break;
      }
      const kind = view.getUint8(4);
      take({
        hevc: (kind & HEVC) > 0,
        whole: (kind & WHOLE) > 0,
        timeUs: view.getFloat64(5),
        data: rest.slice(at + 4 + HEAD, at + 4 + length),
      });
      at += 4 + length;
    }
    rest = rest.slice(at);
  };
};
