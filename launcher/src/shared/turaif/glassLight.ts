/**
 * How light plays on a drop of glass of this size: a flat face that rounds off at the rim, lit by a lamp from the
 * upper left and its twin from the lower right, so all four sides carry the same thin bright line. It holds no wallpaper, so one map per size lasts for good.
 */
export interface GlassShape {
  readonly height: number;
  readonly radius: number;
  readonly width: number;
}

const LIGHT = [255, 245, 230] as const;
/** Thick glass is where its colour gathers: clear in the middle, amber brown toward the rim. */
const SHADE = [122, 58, 22] as const;
const KEY = [-0.57, -0.7, 0.43] as const;
const FILL = [0.57, 0.7, 0.43] as const;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (from: number, to: number, value: number) => {
  const part = clamp((value - from) / (to - from));
  return part * part * (3 - 2 * part);
};

/** Width of the rounded rim. */
export const rimWidth = ({ width, height }: GlassShape) => Math.min(32, Math.max(11, Math.min(width, height) * 0.2));

/** Red, green, blue and alpha of the point worked out last. */
const point = new Float32Array(4);
/** Works out one point of the drop, x and y from its middle. */
const lightAt = ({ width, height, radius }: GlassShape, rim: number, x: number, y: number) => {
  point.fill(0);
  const halfWidth = width / 2;
  const halfHeight = height / 2;
  const corner = Math.min(radius, halfWidth, halfHeight);
  const signY = y < 0 ? -1 : 1;
  const outY = Math.abs(y) - (halfHeight - corner);
  const signX = x < 0 ? -1 : 1;
  const outX = Math.abs(x) - (halfWidth - corner);
  // Distance to the edge, and the way out.
  let inside: number;
  let awayX = 0;
  let awayY = 0;
  if (outX > 0 && outY > 0) {
    const reach = Math.sqrt(outX * outX + outY * outY);
    inside = corner - reach;
    awayX = (signX * outX) / reach;
    awayY = (signY * outY) / reach;
  } else if (outX > outY) {
    inside = corner - outX;
    awayX = signX;
  } else {
    inside = corner - outY;
    awayY = signY;
  }
  if (inside <= -1) {
    return;
  }
  // The surface falls away toward the rim like the side of a drop; the face itself is a very shallow dome.
  const fall = 1 - clamp(inside / rim);
  const slope = Math.min(3.4, (fall * fall * fall) / Math.pow(Math.max(0.004, 1 - Math.pow(fall, 4)), 0.75));
  const tiltX = awayX * slope + (x / halfWidth) * 0.07;
  const tiltY = awayY * slope + (y / halfHeight) * 0.1;
  const size = Math.sqrt(tiltX * tiltX + tiltY * tiltY + 1);
  const facing = 1 / size;
  const mirrorX = 2 * facing * (tiltX / size);
  const mirrorY = 2 * facing * (tiltY / size);
  const mirrorZ = 2 * facing * facing - 1;
  const edge = Math.pow(1 - facing, 2.2);
  const key = mirrorX * KEY[0] + mirrorY * KEY[1] + mirrorZ * KEY[2];
  const fill = mirrorX * FILL[0] + mirrorY * FILL[1] + mirrorZ * FILL[2];
  // Lamps mirrored in the curve: long soft crescents that thin out along the sides.
  const crescent =
    ease(0.66, 0.99, key) * 1.1 + ease(0.9, 1, key) * 0.6 + ease(0.66, 0.99, fill) * 1 + ease(0.9, 1, fill) * 0.5;
  // The room mirrored in the face: a pale sheet of light with a curved lower border.
  const border = halfHeight * (0.12 - 0.42 * (x / halfWidth) - 0.16 * (x / halfWidth) * (x / halfWidth));
  const sheet =
    ease(0, 0.3, (border - y) / (halfHeight * 1.5)) *
    (0.03 + 0.1 * clamp((border - y) / (halfHeight * 1.3))) *
    (1 - fall * fall);
  const light = clamp((crescent + edge * (0.4 + 0.34 * Math.max(0, -awayY)) + sheet) * clamp(inside + 0.6));
  const body = Math.exp(-inside / (rim * 1.5));
  const shade = clamp((body * 0.46 + (1 - facing) * 0.24) * (1 - Math.min(1, crescent))) * clamp(inside + 0.6);
  const alpha = light + shade * (1 - light);
  if (alpha > 0) {
    for (let channel = 0; channel < 3; channel++) {
      point[channel] = (LIGHT[channel] * light + SHADE[channel] * shade * (1 - light)) / alpha;
    }
    point[3] = alpha * 255;
  }
};

/** Where the light is worked out along one side: every pixel round the corners, every eighth between them. */
const APART = 8;
const places = (size: number, dense: number) => {
  const list: number[] = [];
  for (let at = 0; at < size - 1;) {
    list.push(at);
    const between = at >= dense && at < size - dense - 1;
    at += between ? Math.min(APART, size - dense - 1 - at) : 1;
  }
  return [...list, size - 1];
};

/**
 * Between the corners the light changes slowly, so it is worked out at a tenth of the pixels and drawn out over the
 * rest: pixel by pixel one start of Home cost a TCL TV most of a second.
 */
export const glassLight = (shape: GlassShape, scale = 1): Uint8ClampedArray<ArrayBuffer> => {
  const columns = Math.round(shape.width * scale);
  const rows = Math.round(shape.height * scale);
  const pixels = new Uint8ClampedArray(new ArrayBuffer(columns * rows * 4));
  const rim = rimWidth(shape);
  const dense = Math.ceil((Math.max(rim, Math.min(shape.radius, shape.width / 2, shape.height / 2)) + 2) * scale);
  const across = places(columns, dense);
  const down = places(rows, dense);
  const lineAt = (row: number) => {
    const line = new Float32Array(across.length * 4);
    const y = (row + 0.5) / scale - shape.height / 2;
    across.forEach((column, index) => {
      lightAt(shape, rim, (column + 0.5) / scale - shape.width / 2, y);
      line.set(point, index * 4);
    });
    return line;
  };
  let upper = lineAt(down[0]);
  for (let step = 0; step < down.length; step++) {
    const from = down[step];
    const to = down[step + 1] ?? from + 1;
    const lower = step + 1 < down.length ? lineAt(to) : upper;
    for (let row = from; row < to; row++) {
      const low = (row - from) / (to - from);
      for (let index = 0; index < across.length; index++) {
        const left = across[index];
        const right = across[index + 1] ?? left + 1;
        const here = index * 4;
        const next = index + 1 < across.length ? here + 4 : here;
        for (let channel = 0; channel < 4; channel++) {
          const start = upper[here + channel] + (lower[here + channel] - upper[here + channel]) * low;
          const end = upper[next + channel] + (lower[next + channel] - upper[next + channel]) * low;
          const grow = (end - start) / (right - left);
          for (let column = left; column < right; column++) {
            pixels[(row * columns + column) * 4 + channel] = start + grow * (column - left);
          }
        }
      }
    }
    upper = lower;
  }
  return pixels;
};
