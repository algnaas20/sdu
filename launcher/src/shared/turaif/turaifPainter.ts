/* eslint-disable no-param-reassign -- a canvas is drawn by setting its context */
import { moonAge, type TuraifMoment, type TuraifScene } from "./turaifTimeline";

/** The page is laid out at this size on every TV (index.html). */
export const TURAIF_WIDTH = 1920;
export const TURAIF_HEIGHT = 1080;
const LAND_TOP = 500;
const SOFT_WIDTH = 480;
const SOFT_HEIGHT = 270;
const CLEAR_WIDTH = 960;
const CLEAR_HEIGHT = 540;
const TAU = Math.PI * 2;

/** How deep the brown of the glass is at each hour: cream text must stay readable over a bright sky. */
const GLASS_TINT: Record<TuraifScene, number> = {
  night: 0.3,
  dawn: 0.5,
  sunrise: 0.86,
  noon: 0.92,
  asr: 0.92,
  sunset: 0.74,
  dusk: 0.5,
};

const makeCanvas = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

interface Star {
  readonly light: number;
  readonly size: number;
  readonly x: number;
  readonly y: number;
}

/** A fixed sky of stars: the same every night, denser toward the top. */
const stars: readonly Star[] = (() => {
  let seed = 20261224;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  return Array.from({ length: 240 }, () => {
    const bright = random();
    return {
      x: random() * TURAIF_WIDTH,
      y: Math.pow(random(), 1.5) * 640,
      size: bright > 0.94 ? 1.9 : 0.7 + bright * 0.6,
      light: bright > 0.94 ? 0.95 : 0.25 + random() * 0.45,
    };
  });
})();

const glow = (
  context: CanvasRenderingContext2D,
  { x, y }: { x: number; y: number },
  radius: number,
  colour: string,
  strength: number,
) => {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, `rgba(${colour},${strength})`);
  gradient.addColorStop(0.18, `rgba(${colour},${strength * 0.46})`);
  gradient.addColorStop(0.48, `rgba(${colour},${strength * 0.13})`);
  gradient.addColorStop(1, `rgba(${colour},0)`);
  context.fillStyle = gradient;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
};

const drawSun = (context: CanvasRenderingContext2D, sun: NonNullable<TuraifMoment["sun"]>) => {
  const low = 1 - Math.min(1, sun.height * 1.7);
  const colour = `255,${Math.round(236 - 78 * low)},${Math.round(196 - 118 * low)}`;
  context.save();
  context.globalCompositeOperation = "lighter";
  glow(context, sun, 460 + 160 * low, colour, 0.5);
  glow(context, sun, 130, "255,232,190", 0.34);
  context.restore();
  const radius = 25 + 15 * low;
  const disc = context.createRadialGradient(sun.x, sun.y, radius * 0.7, sun.x, sun.y, radius);
  disc.addColorStop(0, `rgba(255,${Math.round(253 - 5 * low)},${Math.round(242 - 24 * low)},1)`);
  disc.addColorStop(1, `rgba(${colour},0)`);
  context.fillStyle = disc;
  context.fillRect(sun.x - radius, sun.y - radius, radius * 2, radius * 2);
};

/** The lit part of the disc for the moon's age, softened along the edge of the shadow. */
const moonDisc = (texture: CanvasImageSource, age: number, size: number) => {
  const mask = makeCanvas(size, size);
  const shape = mask.getContext("2d");
  const disc = makeCanvas(size, size);
  const context = disc.getContext("2d");
  if (!shape || !context) {
    return disc;
  }
  const r = size / 2;
  const waxing = age <= 0.5;
  const steps = 6;
  shape.fillStyle = `rgba(255,255,255,${1 / steps})`;
  shape.globalCompositeOperation = "lighter";
  shape.translate(r, r);
  // The horns of a crescent over Riyadh point up and away from the sun that has just set.
  shape.rotate(waxing ? 0.7 : -0.7);
  for (let index = 0; index < steps; index++) {
    const bulge = Math.cos(TAU * Math.min(0.999, Math.max(0.001, age + (index / steps - 0.5) * 0.035)));
    const side = waxing ? 1 : -1;
    shape.beginPath();
    for (let step = 0; step <= 60; step++) {
      const angle = -Math.PI / 2 + (Math.PI * step) / 60;
      shape.lineTo(side * Math.cos(angle) * r, Math.sin(angle) * r);
    }
    for (let step = 60; step >= 0; step--) {
      const angle = -Math.PI / 2 + (Math.PI * step) / 60;
      shape.lineTo(side * Math.cos(angle) * r * bulge, Math.sin(angle) * r);
    }
    shape.fill();
  }
  context.drawImage(texture, 0, 0, size, size);
  context.globalCompositeOperation = "destination-in";
  context.drawImage(mask, 0, 0);
  return disc;
};

const drawMoon = (
  context: CanvasRenderingContext2D,
  moon: NonNullable<TuraifMoment["moon"]>,
  texture: CanvasImageSource,
  hijriDay: number,
) => {
  const size = 84;
  // The far town is misty: a moon behind it would shine through the walls, so it fades out above the roofs.
  const clear = Math.min(1, Math.max(0, (640 - moon.y) / 70));
  if (!clear) {
    return;
  }
  const age = moonAge(hijriDay);
  const lit = (1 - Math.cos(TAU * age)) / 2;
  context.save();
  context.globalCompositeOperation = "lighter";
  glow(context, moon, 330, "150,176,235", (0.1 + 0.2 * lit) * clear);
  context.restore();
  context.save();
  context.globalAlpha = 0.1 * clear;
  context.drawImage(texture, moon.x - size / 2, moon.y - size / 2, size, size);
  context.globalAlpha = clear;
  context.drawImage(moonDisc(texture, age, size * 2), moon.x - size / 2, moon.y - size / 2, size, size);
  context.restore();
};

export interface TuraifArt {
  readonly land: CanvasImageSource;
  readonly sky: CanvasImageSource;
}

/** One still picture of the moment. Nothing here runs again until the moment changes. */
export const paintTuraif = (
  canvas: HTMLCanvasElement,
  moment: TuraifMoment,
  art: { readonly from: TuraifArt; readonly to?: TuraifArt; readonly moon?: CanvasImageSource },
  hijriDay: number,
) => {
  const context = canvas.getContext("2d");
  if (!context) {
    return;
  }
  const layer = (name: "land" | "sky", y: number) => {
    context.drawImage(art.from[name], 0, y);
    if (art.to && moment.mix) {
      context.globalAlpha = moment.mix;
      context.drawImage(art.to[name], 0, y);
      context.globalAlpha = 1;
    }
  };
  context.fillStyle = "#05070f";
  context.fillRect(0, 0, TURAIF_WIDTH, TURAIF_HEIGHT);
  layer("sky", 0);
  // The clock and the dates sit on the bare sky.
  const top = context.createLinearGradient(0, 0, 0, 250);
  top.addColorStop(0, "rgba(6,9,20,0.42)");
  top.addColorStop(1, "rgba(6,9,20,0)");
  context.fillStyle = top;
  context.fillRect(0, 0, TURAIF_WIDTH, 250);
  if (moment.stars) {
    context.fillStyle = "#f3ecdd";
    for (const star of stars) {
      context.globalAlpha = star.light * moment.stars * Math.min(1, (680 - star.y) / 260);
      context.beginPath();
      context.arc(star.x, star.y, star.size, 0, TAU);
      context.fill();
    }
    context.globalAlpha = 1;
  }
  if (moment.moon && art.moon) {
    drawMoon(context, moment.moon, art.moon, hijriDay);
  }
  if (moment.sun) {
    drawSun(context, moment.sun);
  }
  layer("land", LAND_TOP);
};

/** The picture as brown glass shows it: every shape still there, its colours drawn toward amber. */
export const clearCopy = (picture: HTMLCanvasElement, clear = makeCanvas(CLEAR_WIDTH, CLEAR_HEIGHT)) => {
  const context = clear.getContext("2d");
  if (context) {
    context.filter = "blur(1px) sepia(0.58) saturate(1.12) brightness(1.04)";
    context.drawImage(picture, -4, -2, CLEAR_WIDTH + 8, CLEAR_HEIGHT + 4);
    context.filter = "none";
  }
  return clear;
};

/** A small soft copy of the picture: the body of every glass card is cut from it, so no card needs a live blur. */
export const softCopy = (picture: HTMLCanvasElement, soft = makeCanvas(SOFT_WIDTH, SOFT_HEIGHT)) => {
  const context = soft.getContext("2d");
  if (!context) {
    return soft;
  }
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.filter = "blur(3px) sepia(0.5) saturate(1.15)";
  // Drawn a little larger than the canvas, so the blur does not pull in empty edges.
  context.drawImage(picture, -8, -5, SOFT_WIDTH + 16, SOFT_HEIGHT + 10);
  context.filter = "none";
  return soft;
};

export interface PaneBox {
  readonly height: number;
  readonly radius: number;
  readonly width: number;
  readonly x: number;
  readonly y: number;
}

const roundedPath = (
  context: CanvasRenderingContext2D,
  inset: number,
  { width, height, radius }: PaneBox,
  fresh = true,
) => {
  const r = Math.max(0, Math.min(radius - inset, (width - inset * 2) / 2, (height - inset * 2) / 2));
  const right = width - inset;
  const bottom = height - inset;
  if (fresh) {
    context.beginPath();
  }
  context.moveTo(inset + r, inset);
  context.arcTo(right, inset, right, bottom, r);
  context.arcTo(right, bottom, inset, bottom, r);
  context.arcTo(inset, bottom, inset, inset, r);
  context.arcTo(inset, inset, right, inset, r);
  context.closePath();
};

const BEVEL = 26;
/** Panels this large are painted at half size: their picture is soft anyway, and opening one must not stall. */
const LARGE_AREA = 500 * 1000;

export interface GlassLook {
  /** Extra tint for panels that carry a lot of text. */
  readonly depth?: number;
}

/**
 * Clear glass over the wallpaper: the picture runs through it, bends in the rounded edge as in a drop of water, and
 * the rim takes the light. It is drawn once per moment into the card's own canvas and costs nothing while it moves.
 */
export const paintGlass = (
  canvas: HTMLCanvasElement,
  box: PaneBox,
  picture: HTMLCanvasElement,
  body: HTMLCanvasElement,
  moment: TuraifMoment,
  { depth = 0 }: GlassLook = {},
) => {
  const context = canvas.getContext("2d");
  if (!context || box.width < 2 || box.height < 2) {
    return;
  }
  const { x, y, width, height } = box;
  const large = width * height > LARGE_AREA;
  const size = large ? 0.5 : 1;
  const rings = large ? 6 : 10;
  const pixels = { width: Math.round(width * size), height: Math.round(height * size) };
  if (canvas.width !== pixels.width || canvas.height !== pixels.height) {
    canvas.width = pixels.width;
    canvas.height = pixels.height;
  }
  const scale = body.width / TURAIF_WIDTH;
  context.setTransform(size, 0, 0, size, 0, 0);
  context.clearRect(0, 0, width, height);
  context.save();
  roundedPath(context, 0, box);
  context.clip();
  context.drawImage(body, x * scale, y * scale, width * scale, height * scale, 0, 0, width, height);
  // Coloured glass takes light away, it does not lay paint over what is behind it: hence multiply.
  const tint = Math.min(
    1,
    GLASS_TINT[moment.from] + (GLASS_TINT[moment.to] - GLASS_TINT[moment.from]) * moment.mix + depth,
  );
  context.globalCompositeOperation = "multiply";
  context.fillStyle = `rgba(160,113,82,${tint})`;
  context.fillRect(0, 0, width, height);
  // At night there is little light to take: the glass glows faintly by itself.
  context.globalCompositeOperation = "lighter";
  context.fillStyle = `rgba(96,54,30,${0.42 - tint * 0.24})`;
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = "source-over";
  // The rounded edge is a lens: every ring outward shows the plain picture from further away.
  for (let step = rings - 1; step >= 0; step--) {
    const outer = (BEVEL * step) / rings;
    const edge = 1 - step / rings;
    const bend = 64 * Math.pow(edge, 2);
    context.save();
    context.beginPath();
    roundedPath(context, outer, box, false);
    roundedPath(context, outer + BEVEL / rings + 0.6, box, false);
    context.clip("evenodd");
    context.globalAlpha = 0.72 * Math.pow(edge, 1.7);
    context.drawImage(picture, x - bend, y - bend, width + bend * 2, height + bend * 2, 0, 0, width, height);
    context.restore();
  }

  // Light on the face from the upper left, and the light that gathers again in the far lower edge.
  const reach = Math.min(520, Math.max(width, height));
  const sheen = context.createRadialGradient(0, 0, 0, 0, 0, reach);
  sheen.addColorStop(0, "rgba(255,240,220,0.3)");
  sheen.addColorStop(0.45, "rgba(255,236,212,0.07)");
  sheen.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = sheen;
  context.fillRect(0, 0, width, height);
  const gather = context.createRadialGradient(width, height, 0, width, height, reach * 0.7);
  gather.addColorStop(0, "rgba(255,240,216,0.17)");
  gather.addColorStop(1, "rgba(255,240,216,0)");
  context.fillStyle = gather;
  context.fillRect(0, 0, width, height);

  const rim = context.createLinearGradient(0, 0, width, height);
  rim.addColorStop(0, "rgba(255,246,232,0.96)");
  rim.addColorStop(0.2, "rgba(255,234,206,0.44)");
  rim.addColorStop(0.5, "rgba(255,226,192,0.18)");
  rim.addColorStop(0.8, "rgba(255,250,240,0.4)");
  rim.addColorStop(1, "rgba(255,252,244,0.9)");
  context.strokeStyle = rim;
  for (const [line, alpha, inset] of [
    [30, 0.05, 0],
    [16, 0.08, 0],
    [8, 0.2, 0],
    [3, 0.95, 0],
    [1.5, 0.34, 8],
  ]) {
    // Lines on the edge itself lose their outer half to the clip.
    context.globalAlpha = alpha;
    context.lineWidth = line;
    roundedPath(context, inset, box);
    context.stroke();
  }
  context.restore();
};

/** Out of focus: seen through the panels that carry text, and behind the list of all apps. */
export const deepCopy = (soft: HTMLCanvasElement, deep = makeCanvas(SOFT_WIDTH, SOFT_HEIGHT)) => {
  const context = deep.getContext("2d");
  if (context) {
    context.filter = "blur(8px)";
    context.drawImage(soft, -24, -14, SOFT_WIDTH + 48, SOFT_HEIGHT + 28);
    context.filter = "none";
  }
  return deep;
};

/** Behind the list of all apps: the same hour, dimmed, so the names read at once. */
export const paintCalm = (canvas: HTMLCanvasElement, deep: HTMLCanvasElement) => {
  const context = canvas.getContext("2d");
  if (!context) {
    return;
  }
  context.drawImage(deep, 0, 0, canvas.width, canvas.height);
  const shade = context.createLinearGradient(0, 0, 0, canvas.height);
  shade.addColorStop(0, "rgba(40,25,18,0.56)");
  shade.addColorStop(1, "rgba(26,16,12,0.72)");
  context.fillStyle = shade;
  context.fillRect(0, 0, canvas.width, canvas.height);
};
