/**
 * How light plays on a drop of glass of this size: a flat face that rounds off at the rim, lit by a wide soft lamp from
 * the upper left and a weaker one from the lower right. It holds no wallpaper, so one map per size lasts for good.
 */
export interface GlassShape {
  readonly height: number;
  readonly radius: number;
  readonly width: number;
}

const LIGHT = [255, 245, 230] as const;
/** Thick glass is where its colour gathers: clear in the middle, amber brown toward the rim. */
const SHADE = [74, 34, 15] as const;
const KEY = [-0.57, -0.7, 0.43] as const;
const FILL = [0.6, 0.68, 0.42] as const;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (from: number, to: number, value: number) => {
  const part = clamp((value - from) / (to - from));
  return part * part * (3 - 2 * part);
};

/** Width of the rounded rim. */
export const rimWidth = ({ width, height }: GlassShape) => Math.min(24, Math.max(10, Math.min(width, height) * 0.16));

export const glassLight = (shape: GlassShape, scale = 1): Uint8ClampedArray<ArrayBuffer> => {
  const { width, height, radius } = shape;
  const columns = Math.round(width * scale);
  const rows = Math.round(height * scale);
  const pixels = new Uint8ClampedArray(new ArrayBuffer(columns * rows * 4));
  const halfWidth = width / 2;
  const halfHeight = height / 2;
  const corner = Math.min(radius, halfWidth, halfHeight);
  const rim = rimWidth(shape);
  for (let row = 0; row < rows; row++) {
    const y = (row + 0.5) / scale - halfHeight;
    const signY = y < 0 ? -1 : 1;
    const outY = Math.abs(y) - (halfHeight - corner);
    for (let column = 0; column < columns; column++) {
      const x = (column + 0.5) / scale - halfWidth;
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
      if (inside > -1) {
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
        const crescent = ease(0.5, 0.98, key) * 0.92 + ease(0.86, 1, key) * 0.45 + ease(0.66, 1, fill) * 0.7;
        // The room mirrored in the face: a pale sheet of light with a curved lower border.
        const border = halfHeight * (0.12 - 0.42 * (x / halfWidth) - 0.16 * (x / halfWidth) * (x / halfWidth));
        const sheet =
          ease(0, 0.3, (border - y) / (halfHeight * 1.5)) *
          (0.1 + 0.27 * clamp((border - y) / (halfHeight * 1.3))) *
          (1 - fall * fall);
        // Light that went through gathers again just inside the far rim.
        const far = Math.max(0, awayX * 0.62 + awayY * 0.78);
        const near = (inside - rim * 0.62) / (rim * 0.42);
        const gathered = 0.5 * far * Math.exp(-near * near);
        const light = clamp(
          (crescent + edge * (0.4 + 0.34 * Math.max(0, -awayY)) + sheet + gathered) * clamp(inside + 0.6),
        );
        const body = Math.exp(-inside / (rim * 1.5));
        const shade = clamp((body * 0.5 + (1 - facing) * 0.2) * (1 - Math.min(1, crescent))) * clamp(inside + 0.6);
        const alpha = light + shade * (1 - light);
        const at = (row * columns + column) * 4;
        if (alpha > 0) {
          for (let channel = 0; channel < 3; channel++) {
            pixels[at + channel] = (LIGHT[channel] * light + SHADE[channel] * shade * (1 - light)) / alpha;
          }
          pixels[at + 3] = alpha * 255;
        }
      }
    }
  }
  return pixels;
};
