import type { CameraZoom } from "./cameras";

const PICTURES = 8;
const LONGEST_MS = 6000;
const WIDE = 1920;
const HIGH = 1080;
/** Of a difference this large (0 to 255) only a third still counts: something moved. */
const MOVED = 10;
const AROUND = 2;
const SHARPER = 1.4;
/** An edge weaker than this is what is left of the noise and is not drawn tighter. */
const WEAK = 5;
/** Red, green, blue and how opaque: four numbers for each point of a canvas. */
const STEP = 4;

const lightAt = (points: Uint8ClampedArray, at: number) =>
  (77 * points[at] + 150 * points[at + 1] + 29 * points[at + 2]) >> 8;
const within = (value: number, size: number) => Math.max(0, Math.min(size - 1, value));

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
    merged() {
      const points = new Uint8ClampedArray(sums.length);
      for (let at = 0; at < sums.length; at += STEP) {
        const all = sums[at + 3] || 1;
        points[at] = sums[at] / all;
        points[at + 1] = sums[at + 1] / all;
        points[at + 2] = sums[at + 2] / all;
        points[at + 3] = 255;
      }
      return points;
    },
  };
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

/** Each point away from the mean of those around it, as far apart as one point of the camera is large here. */
export const sharpen = (points: Uint8ClampedArray, wide: number, high: number, reach: number) => {
  const sharp = points.slice();
  const light = new Uint8Array(wide * high);
  for (let at = 0; at < light.length; at++) {
    light[at] = lightAt(points, at * STEP);
  }
  for (let y = 0; y < high; y++) {
    const above = within(y - reach, high) * wide;
    const below = within(y + reach, high) * wide;
    const line = y * wide;
    for (let x = 0; x < wide; x++) {
      const beside = light[line + within(x - reach, wide)] + light[line + within(x + reach, wide)];
      const edge = light[line + x] - (beside + light[above + x] + light[below + x]) / 4;
      if (Math.abs(edge) > WEAK) {
        const more = (edge - Math.sign(edge) * WEAK) * SHARPER;
        const at = (line + x) * STEP;
        sharp[at] += more;
        sharp[at + 1] += more;
        sharp[at + 2] += more;
      }
    }
  }
  return sharp;
};

/** The part of a still that is looked at, never more points than the TV shows. */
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

/**
 * Makes a part of a camera's picture clearer: a few stills of full size from the recorder, one after the other, laid over
 * each other. The camera stands still, so what is really there adds up while noise and blocks go; where something moved
 * the first still alone counts. Then its light is spread and its edges are drawn tighter. Nothing is guessed. The same as
 * android/.../CamClear.java. The answer is an address for an image; undefined when there is no still.
 */
export const clearPicture = async (next: () => Promise<Blob | undefined>, zoom: CameraZoom) => {
  const until = Date.now() + LONGEST_MS;
  let part: ReturnType<typeof partOf> | undefined;
  let laid: ReturnType<typeof layPictures> | undefined;
  let small: ReturnType<typeof canvasOf> | undefined;
  // The next still is on its way while this one is worked on.
  let coming: Promise<Blob | undefined> | undefined = next();
  for (let count = 1; coming; count++) {
    const blob: Blob | undefined = await coming;
    coming = count < PICTURES && Date.now() < until ? next() : undefined;
    if (!blob) {
      break;
    }
    const still = await createImageBitmap(blob);
    part = part ?? partOf(still, zoom);
    small = small ?? canvasOf(part.outWide, part.outHigh);
    laid = laid ?? layPictures(part.outWide, part.outHigh);
    small.paint.drawImage(still, part.left, part.top, part.wide, part.high, 0, 0, part.outWide, part.outHigh);
    still.close();
    laid.add(small.paint.getImageData(0, 0, part.outWide, part.outHigh).data);
  }
  if (!laid || !small || !part) {
    return undefined;
  }
  small.paint.putImageData(new ImageData(spreadLight(laid.merged()), part.outWide, part.outHigh), 0, 0);
  const large = canvasOf(WIDE, HIGH);
  large.paint.drawImage(small.canvas, 0, 0, WIDE, HIGH);
  const { data } = large.paint.getImageData(0, 0, WIDE, HIGH);
  const reach = Math.max(1, Math.floor(WIDE / part.outWide));
  large.paint.putImageData(new ImageData(sharpen(data, WIDE, HIGH, reach), WIDE, HIGH), 0, 0);
  return large.canvas.toDataURL("image/jpeg", 0.92);
};
