import type { CameraZoom } from "./cameras";

const WIDE = 1920;
const HIGH = 1080;
/** Of a difference this large (0 to 255) only a third still counts: something moved. */
const MOVED = 10;
const AROUND = 2;
/** How soft the picture of such a camera is, in its own points. */
const SOFT = 0.9;
/** Fewer than that and it is not worth showing. */
const LEAST = 4;
/** Red, green, blue and how opaque: four numbers for each point of a canvas. */
const STEP = 4;
const RED = 0.299;
const GREEN = 0.587;
const BLUE = 0.114;

const lightAt = (points: Uint8ClampedArray, at: number) =>
  (77 * points[at] + 150 * points[at + 1] + 29 * points[at + 2]) >> 8;
const within = (value: number, size: number) => Math.max(0, Math.min(size - 1, value));

/** More pictures of a small part, which cost little; fewer of a large one. */
export const picturesFor = (points: number) => {
  if (points <= 260_000) {
    return 40;
  }
  return points <= 1_000_000 ? 24 : 12;
};

/** How light it is around each point: the mean of a square, first along the lines and then down them. */
export const lightAround = (points: Uint8ClampedArray, wide: number, high: number) => {
  const along = new Uint16Array(wide * high);
  for (let y = 0; y < high; y++) {
    const line = y * wide;
    let sum = 0;
    for (let x = -AROUND; x <= AROUND; x++) {
      sum += lightAt(points, (line + within(x, wide)) * STEP);
    }
    for (let x = 0; x < wide; x++) {
      along[line + x] = sum;
      sum +=
        lightAt(points, (line + within(x + AROUND + 1, wide)) * STEP) -
        lightAt(points, (line + within(x - AROUND, wide)) * STEP);
    }
  }
  const around = new Uint8Array(wide * high);
  const sums = new Uint32Array(wide);
  for (let y = -AROUND; y <= AROUND; y++) {
    const line = within(y, high) * wide;
    for (let x = 0; x < wide; x++) {
      sums[x] += along[line + x];
    }
  }
  const size = (2 * AROUND + 1) ** 2;
  for (let y = 0; y < high; y++) {
    const enters = within(y + AROUND + 1, high) * wide;
    const leaves = within(y - AROUND, high) * wide;
    for (let x = 0; x < wide; x++) {
      around[y * wide + x] = sums[x] / size;
      sums[x] += along[enters + x] - along[leaves + x];
    }
  }
  return around;
};

/** Pictures of the same place laid over each other; where one differs from the first, the first counts. */
export const layPictures = (wide: number, high: number) => {
  const sums = new Float32Array(wide * high * STEP);
  const weights = Float32Array.from({ length: 256 }, (_, apart) => Math.exp(-(apart * apart) / (MOVED * MOVED)));
  let first: Uint8Array | undefined;
  const lightOf = (at: number) => (RED * sums[at] + GREEN * sums[at + 1] + BLUE * sums[at + 2]) / (sums[at + 3] || 1);
  return {
    add(points: Uint8ClampedArray) {
      const light = lightAround(points, wide, high);
      first = first ?? light;
      for (let at = 0; at < light.length; at++) {
        const weight = weights[Math.abs(light[at] - first[at])];
        const point = at * STEP;
        sums[point] += weight * points[point];
        sums[point + 1] += weight * points[point + 1];
        sums[point + 2] += weight * points[point + 2];
        sums[point + 3] += weight;
      }
    },
    /** The light of each point, finer than any single picture knows it. */
    light: () => Float32Array.from({ length: wide * high }, (_, at) => lightOf(at * STEP)),
    /** The colours, with this light instead of their own where it is given. */
    merged(light?: Float32Array) {
      const points = new Uint8ClampedArray(sums.length);
      for (let at = 0; at < sums.length; at += STEP) {
        const all = sums[at + 3] || 1;
        const more = light ? light[at / STEP] - lightOf(at) : 0;
        points[at] = sums[at] / all + more;
        points[at + 1] = sums[at + 1] / all + more;
        points[at + 2] = sums[at + 2] / all + more;
        points[at + 3] = 255;
      }
      return points;
    },
  };
};

/** How the light of one point lies on those beside it: the middle, then one, two and three away. */
const SPREAD = (() => {
  const parts = [0, 1, 2, 3].map((away) => Math.exp(-(away * away) / (2 * SOFT * SOFT)));
  const all = parts[0] + 2 * (parts[1] + parts[2] + parts[3]);
  return parts.map((part) => part / all);
})();

/** The same picture as soft as the lens makes it. What it gives back is written over by the next one. */
const createSoftener = (wide: number, high: number) => {
  const [middle, one, two, three] = SPREAD;
  const room = new Float32Array(wide * high);
  const soft = new Float32Array(wide * high);
  return (from: Float32Array) => {
    for (let y = 0; y < high; y++) {
      const line = y * wide;
      for (let x = 0; x < wide; x++) {
        room[line + x] =
          middle * from[line + x] +
          one * (from[line + within(x - 1, wide)] + from[line + within(x + 1, wide)]) +
          two * (from[line + within(x - 2, wide)] + from[line + within(x + 2, wide)]) +
          three * (from[line + within(x - 3, wide)] + from[line + within(x + 3, wide)]);
      }
    }
    for (let y = 0; y < high; y++) {
      const line = y * wide;
      const [up1, up2, up3] = [1, 2, 3].map((away) => within(y - away, high) * wide);
      const [down1, down2, down3] = [1, 2, 3].map((away) => within(y + away, high) * wide);
      for (let x = 0; x < wide; x++) {
        soft[line + x] =
          middle * room[line + x] +
          one * (room[up1 + x] + room[down1 + x]) +
          two * (room[up2 + x] + room[down2 + x]) +
          three * (room[up3 + x] + room[down3 + x]);
      }
    }
    return soft;
  };
};

/** Which picture becomes this one when it is as soft as that (Richardson and Lucy): so many steps towards it. */
export const unsoftened = (light: Float32Array, wide: number, high: number, steps: number) => {
  const seen = light.map((value) => Math.max(0.5, value));
  const guess = seen.slice();
  const soften = createSoftener(wide, high);
  const apart = new Float32Array(seen.length);
  for (let step = 0; step < steps; step++) {
    const soft = soften(guess);
    for (let at = 0; at < seen.length; at++) {
      apart[at] = seen[at] / Math.max(0.5, soft[at]);
    }
    const back = soften(apart);
    for (let at = 0; at < seen.length; at++) {
      guess[at] *= back[at];
    }
  }
  return guess;
};

/** The more pictures lie in it, the less noise there is to be drawn out with the rest. */
const stepsFor = (count: number) => {
  if (count >= 30) {
    return 14;
  }
  return count >= 16 ? 9 : 5;
};

/** The darkest hundredth becomes dark and the lightest light, but never more than twice as strong. */
export const spreadLight = (points: Uint8ClampedArray) => {
  const counts = new Uint32Array(256);
  for (let at = 0; at < points.length; at += STEP) {
    counts[lightAt(points, at)]++;
  }
  const few = points.length / STEP / 100;
  let low = 0;
  for (let sum = counts[0]; sum < few && low < 255; sum += counts[low]) {
    low++;
  }
  let most = 255;
  for (let sum = counts[255]; sum < few && most > 0; sum += counts[most]) {
    most--;
  }
  const gain = Math.min(2, 255 / Math.max(1, most - low));
  const middle = (low + most) / 2;
  const more = Math.max(middle / 2 + 63.75, 90) - middle * gain;
  return points.map((value, at) => (at % STEP === STEP - 1 ? value : value * gain + more));
};

/** The part of a picture that is looked at, never more points than the TV shows. */
export const partOf = (still: { height: number; width: number }, { times, x, y }: CameraZoom) => {
  const wide = Math.floor(still.width / times);
  const high = Math.floor(still.height / times);
  const less = Math.min(1, WIDE / wide);
  return {
    high,
    left: Math.max(0, Math.min(still.width - wide, Math.round(x * still.width - wide / 2))),
    outHigh: Math.round(high * less),
    outWide: Math.round(wide * less),
    top: Math.max(0, Math.min(still.height - high, Math.round(y * still.height - high / 2))),
    wide,
  };
};

const canvasOf = (wide: number, high: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = wide;
  canvas.height = high;
  const paint = canvas.getContext("2d", { willReadFrequently: true });
  if (!paint) {
    throw new Error("No canvas");
  }
  paint.imageSmoothingQuality = "high";
  return { canvas, paint };
};

export interface ClearFrame {
  readonly height: number;
  readonly image: CanvasImageSource;
  readonly width: number;
}
/** Hands over pictures of one camera, as large as the camera makes them, until it is told false or has no more. */
export type ClearFrames = (take: (frame: ClearFrame) => boolean) => Promise<void>;

/**
 * Makes a part of a camera's picture clearer: some pictures of the camera's own stream, laid over each other. The camera
 * stands still, so what is really there adds up while noise and blocks go; where something moved the first picture alone
 * counts. Then the softness of the lens is taken back as far as that can be done without making anything up, and the light is
 * spread. What the camera never saw stays unreadable. The same as android/.../CamClear.java. The answer is an address for an
 * image; undefined when there are no pictures to make it of.
 */
export const clearPicture = async (frames: ClearFrames, zoom: CameraZoom) => {
  let part: ReturnType<typeof partOf> | undefined;
  let laid: ReturnType<typeof layPictures> | undefined;
  let small: ReturnType<typeof canvasOf> | undefined;
  let count = 0;
  await frames((frame) => {
    part = part ?? partOf(frame, zoom);
    small = small ?? canvasOf(part.outWide, part.outHigh);
    laid = laid ?? layPictures(part.outWide, part.outHigh);
    small.paint.drawImage(frame.image, part.left, part.top, part.wide, part.high, 0, 0, part.outWide, part.outHigh);
    laid.add(small.paint.getImageData(0, 0, part.outWide, part.outHigh).data);
    return ++count < picturesFor(part.outWide * part.outHigh);
  });
  if (!laid || !small || !part || count < LEAST) {
    return undefined;
  }
  const { outHigh, outWide } = part;
  const clear = spreadLight(laid.merged(unsoftened(laid.light(), outWide, outHigh, stepsFor(count))));
  small.paint.putImageData(new ImageData(clear, outWide, outHigh), 0, 0);
  const large = canvasOf(WIDE, HIGH);
  large.paint.drawImage(small.canvas, 0, 0, WIDE, HIGH);
  return large.canvas.toDataURL("image/jpeg", 0.92);
};
